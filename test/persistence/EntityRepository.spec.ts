import 'reflect-metadata';
import { describe, it, beforeEach, afterEach } from 'mocha';
import { expect } from 'chai';
import { EntityFactory } from '../../src/core/EntityFactory';
import { MapDatabase, BetterSqliteDriver, EntityRepository } from '../../src/persistence';
import { 
    registerTestEntityTypes, 
    clearTestEntityTypes,
    TestBox,
    TestPlayer,
    TestItem,
    TestPositionComponent
} from './fixtures/PersistenceFixtures';

describe('EntityRepository', () => {
    let db: MapDatabase;
    let repo: EntityRepository;
    
    beforeEach(() => {
        clearTestEntityTypes();
        registerTestEntityTypes();
        
        const driver = new BetterSqliteDriver(':memory:', { memory: true });
        db = new MapDatabase(driver);
        repo = new EntityRepository(db);
        
        // Create a test map
        db.createMap({ 
            id: 'test-map', 
            name: 'Test Map', 
            bounds: { x: 0, y: 0, width: 1000, height: 1000 } 
        });
    });
    
    afterEach(() => {
        db.close();
        clearTestEntityTypes();
    });
    
    describe('save', () => {
        it('should save an entity to the database', () => {
            const entity = EntityFactory.create(TestBox, b => b
                .withId('save-test-1')
                .override(TestPositionComponent, p => p.withX(100).withY(200))
            );
            
            repo.save(entity, 'test-map');
            
            // Verify in database
            const row = db.getEntity('save-test-1');
            expect(row).to.not.be.undefined;
            expect(row!.entity_type).to.equal('TestBox');
            expect(row!.pos_x).to.equal(100);
            expect(row!.pos_y).to.equal(200);
        });
        
        it('should throw error for entity without EntityType', async () => {
            // Create entity directly without EntityFactory
            const { Entity } = await import('../../src/core/Entity');
            const entity = new Entity('orphan-entity');
            
            expect(() => {
                repo.save(entity, 'test-map');
            }).to.throw(/EntityType not found/);
        });
        
        it('should update existing entity on re-save', () => {
            const entity = EntityFactory.create(TestBox, b => b
                .withId('update-test')
                .override(TestPositionComponent, p => p.withX(10).withY(20))
            );
            
            repo.save(entity, 'test-map');
            
            // Modify and re-save (create new entity with same ID)
            const updatedEntity = EntityFactory.create(TestBox, b => b
                .withId('update-test')
                .override(TestPositionComponent, p => p.withX(999).withY(888))
            );
            
            repo.save(updatedEntity, 'test-map');
            
            const row = db.getEntity('update-test');
            expect(row!.pos_x).to.equal(999);
            expect(row!.pos_y).to.equal(888);
        });
        
        it('should extract spatial position when EntityType has spatialConfig', () => {
            const entity = EntityFactory.create(TestBox, b => b
                .withId('spatial-test')
                .override(TestPositionComponent, p => p.withX(777).withY(666))
            );
            
            repo.save(entity, 'test-map');
            
            const row = db.getEntity('spatial-test');
            expect(row!.pos_x).to.equal(777);
            expect(row!.pos_y).to.equal(666);
        });
    });
    
    describe('saveMany', () => {
        it('should save multiple entities in a transaction', () => {
            const entities = [
                EntityFactory.create(TestBox, b => b
                    .withId('batch-1')
                    .override(TestPositionComponent, p => p.withX(0).withY(0))
                ),
                EntityFactory.create(TestBox, b => b
                    .withId('batch-2')
                    .override(TestPositionComponent, p => p.withX(100).withY(100))
                ),
                EntityFactory.create(TestBox, b => b
                    .withId('batch-3')
                    .override(TestPositionComponent, p => p.withX(200).withY(200))
                )
            ];
            
            repo.saveMany(entities, 'test-map');
            
            expect(db.getEntity('batch-1')).to.not.be.undefined;
            expect(db.getEntity('batch-2')).to.not.be.undefined;
            expect(db.getEntity('batch-3')).to.not.be.undefined;
        });
    });
    
    describe('loadByMap', () => {
        it('should load all entities for a map', () => {
            // Save some entities
            const e1 = EntityFactory.create(TestBox, b => b
                .withId('load-1')
                .override(TestPositionComponent, p => p.withX(10).withY(20))
            );
            const e2 = EntityFactory.create(TestPlayer, b => b
                .withId('load-2')
                .override(TestPositionComponent, p => p.withX(30).withY(40))
            );
            
            repo.saveMany([e1, e2], 'test-map');
            
            const entities = repo.loadByMap('test-map');
            
            expect(entities).to.have.length(2);
            expect(entities.map(e => e.id)).to.include.members(['load-1', 'load-2']);
        });
        
        it('should sort entities by loadOrder', () => {
            // Save in reverse order
            const item = EntityFactory.create(TestItem, b => b
                .withId('item-1')
                .override(TestPositionComponent, p => p.withX(0).withY(0))
            );
            const player = EntityFactory.create(TestPlayer, b => b
                .withId('player-1')
                .override(TestPositionComponent, p => p.withX(0).withY(0))
            );
            const box = EntityFactory.create(TestBox, b => b
                .withId('box-1')
                .override(TestPositionComponent, p => p.withX(0).withY(0))
            );
            
            repo.saveMany([item, player, box], 'test-map');
            
            const entities = repo.loadByMap('test-map');
            
            // Should be sorted: Box(10), Player(20), Item(30)
            expect(entities[0].prefabType?.typeName).to.equal('TestBox');
            expect(entities[1].prefabType?.typeName).to.equal('TestPlayer');
            expect(entities[2].prefabType?.typeName).to.equal('TestItem');
        });
    });
    
    describe('loadByMapWithParents', () => {
        it('should return entities with parent relationship map', () => {
            const parent = EntityFactory.create(TestBox, b => b
                .withId('parent-entity')
                .override(TestPositionComponent, p => p.withX(0).withY(0))
            );
            const child = EntityFactory.create(TestBox, b => b
                .withId('child-entity')
                .override(TestPositionComponent, p => p.withX(10).withY(10))
            );
            
            child.setParent(parent);
            
            repo.saveMany([parent, child], 'test-map');
            
            const { entities, parentMap } = repo.loadByMapWithParents('test-map');
            
            expect(entities).to.have.length(2);
            expect(parentMap.get('child-entity')).to.equal('parent-entity');
            expect(parentMap.has('parent-entity')).to.be.false; // Parent has no parent
        });
    });
    
    describe('load', () => {
        it('should load a single entity by ID', () => {
            const entity = EntityFactory.create(TestBox, b => b
                .withId('single-load')
                .override(TestPositionComponent, p => p.withX(55).withY(66))
            );
            
            repo.save(entity, 'test-map');
            
            const loaded = repo.load('single-load');
            
            expect(loaded).to.not.be.undefined;
            expect(loaded!.id).to.equal('single-load');
            
            const pos = loaded!.getComponent(TestPositionComponent);
            expect(pos!.x).to.equal(55);
            expect(pos!.y).to.equal(66);
        });
        
        it('should return undefined for non-existent entity', () => {
            const loaded = repo.load('does-not-exist');
            expect(loaded).to.be.undefined;
        });
    });
    
    describe('delete', () => {
        it('should delete an entity', () => {
            const entity = EntityFactory.create(TestBox, b => b
                .withId('to-delete')
                .override(TestPositionComponent, p => p.withX(0).withY(0))
            );
            
            repo.save(entity, 'test-map');
            expect(repo.exists('to-delete')).to.be.true;
            
            repo.delete('to-delete');
            expect(repo.exists('to-delete')).to.be.false;
        });
    });
    
    describe('deleteMany', () => {
        it('should delete multiple entities', () => {
            const entities = [
                EntityFactory.create(TestBox, b => b
                    .withId('del-1')
                    .override(TestPositionComponent, p => p.withX(0).withY(0))
                ),
                EntityFactory.create(TestBox, b => b
                    .withId('del-2')
                    .override(TestPositionComponent, p => p.withX(0).withY(0))
                )
            ];
            
            repo.saveMany(entities, 'test-map');
            
            repo.deleteMany(['del-1', 'del-2']);
            
            expect(repo.exists('del-1')).to.be.false;
            expect(repo.exists('del-2')).to.be.false;
        });
    });
    
    describe('findByType', () => {
        it('should find entities by EntityType', () => {
            const box1 = EntityFactory.create(TestBox, b => b
                .withId('find-box-1')
                .override(TestPositionComponent, p => p.withX(0).withY(0))
            );
            const box2 = EntityFactory.create(TestBox, b => b
                .withId('find-box-2')
                .override(TestPositionComponent, p => p.withX(0).withY(0))
            );
            const player = EntityFactory.create(TestPlayer, b => b
                .withId('find-player-1')
                .override(TestPositionComponent, p => p.withX(0).withY(0))
            );
            
            repo.saveMany([box1, box2, player], 'test-map');
            
            const boxes = repo.findByType('test-map', 'TestBox');
            expect(boxes).to.have.length(2);
            expect(boxes.map(e => e.id)).to.include.members(['find-box-1', 'find-box-2']);
            
            const players = repo.findByType('test-map', 'TestPlayer');
            expect(players).to.have.length(1);
            expect(players[0].id).to.equal('find-player-1');
        });
    });
    
    describe('findInBounds', () => {
        it('should find entities within spatial bounds', () => {
            const entities = [
                EntityFactory.create(TestBox, b => b
                    .withId('bounds-1')
                    .override(TestPositionComponent, p => p.withX(50).withY(50))
                ),
                EntityFactory.create(TestBox, b => b
                    .withId('bounds-2')
                    .override(TestPositionComponent, p => p.withX(150).withY(150))
                ),
                EntityFactory.create(TestBox, b => b
                    .withId('bounds-3')
                    .override(TestPositionComponent, p => p.withX(350).withY(350))
                )
            ];
            
            repo.saveMany(entities, 'test-map');
            
            // Query 0-200 x 0-200
            const inBounds = repo.findInBounds('test-map', 0, 0, 200, 200);
            
            expect(inBounds).to.have.length(2);
            expect(inBounds.map(e => e.id)).to.include.members(['bounds-1', 'bounds-2']);
        });
    });
    
    describe('exists', () => {
        it('should return true for existing entity', () => {
            const entity = EntityFactory.create(TestBox, b => b
                .withId('exists-test')
                .override(TestPositionComponent, p => p.withX(0).withY(0))
            );
            
            repo.save(entity, 'test-map');
            expect(repo.exists('exists-test')).to.be.true;
        });
        
        it('should return false for non-existent entity', () => {
            expect(repo.exists('nope')).to.be.false;
        });
    });
    
    describe('countByMap', () => {
        it('should return count of entities for a map', () => {
            expect(repo.countByMap('test-map')).to.equal(0);
            
            const entities = [
                EntityFactory.create(TestBox, b => b
                    .withId('count-1')
                    .override(TestPositionComponent, p => p.withX(0).withY(0))
                ),
                EntityFactory.create(TestBox, b => b
                    .withId('count-2')
                    .override(TestPositionComponent, p => p.withX(0).withY(0))
                )
            ];
            
            repo.saveMany(entities, 'test-map');
            
            expect(repo.countByMap('test-map')).to.equal(2);
        });
    });
    
    describe('getSerializedData', () => {
        it('should return raw serialized data for an entity', () => {
            const entity = EntityFactory.create(TestBox, b => b
                .withId('raw-data-test')
                .override(TestPositionComponent, p => p.withX(111).withY(222))
            );
            
            repo.save(entity, 'test-map');
            
            const data = repo.getSerializedData('raw-data-test');
            
            expect(data).to.not.be.undefined;
            expect(data!.id).to.equal('raw-data-test');
            expect(data!.entityType).to.equal('TestBox');
            expect(data!.overrides).to.be.an('array');
        });
        
        it('should return undefined for non-existent entity', () => {
            const data = repo.getSerializedData('nope');
            expect(data).to.be.undefined;
        });
    });
});

