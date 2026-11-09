import 'reflect-metadata';
import { describe, it, beforeEach, afterEach } from 'mocha';
import { expect } from 'chai';
import { World } from '../../src/core/World';
import { EntityFactory } from '../../src/core/EntityFactory';
import { BaseSystem } from '../../src/core/System';
import { Entity } from '../../src/core/Entity';
import { DirtyFlag } from '../../src/core/DirtyFlag';
import { OperationExecutor } from '../../src/core/SystemOperation';
import { SpatialProjection } from '../../src/projections/SpatialProjection';
import { 
    MapDatabase, 
    BetterSqliteDriver, 
    MapLoader
} from '../../src/persistence';
import { MapLoadedEvent, MapUnloadedEvent } from '../../src/core/WorldEvents';
import { 
    registerTestEntityTypes, 
    clearTestEntityTypes,
    TestBox,
    TestPlayer,
    TestPositionComponent,
    TestHealthComponent,
} from './fixtures/PersistenceFixtures';

describe('MapLoader', () => {
    let db: MapDatabase;
    let loader: MapLoader;
    let world: World;
    
    beforeEach(() => {
        clearTestEntityTypes();
        registerTestEntityTypes();
        
        const driver = new BetterSqliteDriver(':memory:', { memory: true });
        db = new MapDatabase(driver);
        loader = new MapLoader(db);
        world = new World();
        
        // Create test map
        db.createMap({
            id: 'test-map',
            name: 'Test Map',
            bounds: { x: 0, y: 0, width: 1000, height: 1000 },
            metadata: { author: 'Test' }
        });
    });
    
    afterEach(() => {
        db.close();
        clearTestEntityTypes();
    });
    
    describe('load', () => {
        it('should load map metadata', async () => {
            const mapRecord = await loader.load('test-map', world);
            
            expect(mapRecord.id).to.equal('test-map');
            expect(mapRecord.name).to.equal('Test Map');
            expect(mapRecord.bounds).to.deep.equal({ x: 0, y: 0, width: 1000, height: 1000 });
            expect(mapRecord.metadata).to.deep.equal({ author: 'Test' });
        });
        
        it('should throw error for non-existent map', async () => {
            try {
                await loader.load('non-existent', world);
                expect.fail('Should have thrown');
            } catch (error) {
                expect((error as Error).message).to.include('Map not found');
            }
        });
        
        it('should load entities into the world', async () => {
            // Save entities to map
            const repo = loader.entityRepository;
            
            const e1 = EntityFactory.create(TestBox, b => b
                .withId('world-e1')
                .override(TestPositionComponent, p => p.withX(100).withY(100))
            );
            const e2 = EntityFactory.create(TestPlayer, b => b
                .withId('world-e2')
                .override(TestPositionComponent, p => p.withX(200).withY(200))
            );
            
            repo.saveMany([e1, e2], 'test-map');
            
            // Load map
            await loader.load('test-map', world);
            
            // Verify entities are in world
            expect(world.getEntity('world-e1')).to.not.be.undefined;
            expect(world.getEntity('world-e2')).to.not.be.undefined;
        });
        
        it('should restore parent-child relationships', async () => {
            const repo = loader.entityRepository;
            
            // Create parent and child
            const parent = EntityFactory.create(TestBox, b => b
                .withId('parent-box')
                .override(TestPositionComponent, p => p.withX(0).withY(0))
            );
            const child = EntityFactory.create(TestBox, b => b
                .withId('child-box')
                .override(TestPositionComponent, p => p.withX(10).withY(10))
            );
            
            child.setParent(parent);
            
            repo.saveMany([parent, child], 'test-map');
            
            // Load map
            await loader.load('test-map', world);
            
            // Verify parent-child relationship is restored
            const loadedChild = world.getEntity('child-box')!;
            const loadedParent = world.getEntity('parent-box')!;
            
            expect(loadedChild.parent).to.not.be.null;
            expect(loadedChild.parent!.id).to.equal('parent-box');
            expect(loadedParent.children.has('child-box')).to.be.true;
        });
        
        it('should clear existing entities before loading', async () => {
            // Add entity to world
            const existingEntity = EntityFactory.create(TestBox, b => b
                .withId('existing-entity')
                .override(TestPositionComponent, p => p.withX(0).withY(0))
            );
            world.registerEntity(existingEntity);
            
            expect(world.getEntity('existing-entity')).to.not.be.undefined;
            
            // Load map (should clear existing)
            await loader.load('test-map', world);
            
            // Existing entity should be gone
            expect(world.getEntity('existing-entity')).to.be.undefined;
        });
        
        it('should emit MapLoadedEvent', async () => {
            let eventReceived = false;
            let receivedMapId = '';
            let receivedMapName = '';
            
            world.on(MapLoadedEvent, (event: MapLoadedEvent) => {
                eventReceived = true;
                receivedMapId = event.mapId;
                receivedMapName = event.mapName;
            });
            
            await loader.load('test-map', world);
            
            expect(eventReceived).to.be.true;
            expect(receivedMapId).to.equal('test-map');
            expect(receivedMapName).to.equal('Test Map');
        });
        
        it('should call onMapLoad hooks on systems', async () => {
            let hookCalled = false;
            let receivedMapId = '';
            
            class TestSystem extends BaseSystem {
                constructor() {
                    super('TestSystem', 0, 0, DirtyFlag.NONE, []);
                }
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                async execute(_entity: Entity, _dt: number, _executor: OperationExecutor): Promise<void> {
                    // Not used in this test
                }
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                async onMapLoad(mapId: string, _executor: OperationExecutor): Promise<void> {
                    hookCalled = true;
                    receivedMapId = mapId;
                }
            }
            
            world.registerSystem(new TestSystem());
            
            await loader.load('test-map', world);
            
            expect(hookCalled).to.be.true;
            expect(receivedMapId).to.equal('test-map');
        });
    });
    
    describe('unload', () => {
        it('should clear entities from world', async () => {
            // Load map with entities
            const repo = loader.entityRepository;
            const e1 = EntityFactory.create(TestBox, b => b
                .withId('unload-e1')
                .override(TestPositionComponent, p => p.withX(0).withY(0))
            );
            repo.save(e1, 'test-map');
            
            await loader.load('test-map', world);
            expect(world.getEntity('unload-e1')).to.not.be.undefined;
            
            // Unload
            await loader.unload('test-map', world);
            
            expect(world.getEntity('unload-e1')).to.be.undefined;
        });
        
        it('should emit MapUnloadedEvent', async () => {
            let eventReceived = false;
            let receivedMapId = '';
            
            world.on(MapUnloadedEvent, (event: MapUnloadedEvent) => {
                eventReceived = true;
                receivedMapId = event.mapId;
            });
            
            await loader.load('test-map', world);
            await loader.unload('test-map', world);
            
            expect(eventReceived).to.be.true;
            expect(receivedMapId).to.equal('test-map');
        });
        
        it('should call onMapUnload hooks on systems', async () => {
            let hookCalled = false;
            let receivedMapId = '';
            
            class TestSystem extends BaseSystem {
                constructor() {
                    super('TestSystem', 0, 0, DirtyFlag.NONE, []);
                }
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                async execute(_entity: Entity, _dt: number, _executor: OperationExecutor): Promise<void> {
                    // Not used
                }
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                async onMapUnload(mapId: string, _executor: OperationExecutor): Promise<void> {
                    hookCalled = true;
                    receivedMapId = mapId;
                }
            }
            
            world.registerSystem(new TestSystem());
            
            await loader.load('test-map', world);
            await loader.unload('test-map', world);
            
            expect(hookCalled).to.be.true;
            expect(receivedMapId).to.equal('test-map');
        });
    });
    
    describe('saveWorldToMap', () => {
        it('should save all entities from world to database', () => {
            // Create entities in world
            const e1 = EntityFactory.create(TestBox, b => b
                .withId('save-world-e1')
                .override(TestPositionComponent, p => p.withX(50).withY(50))
            );
            const e2 = EntityFactory.create(TestBox, b => b
                .withId('save-world-e2')
                .override(TestPositionComponent, p => p.withX(150).withY(150))
            );
            
            world.registerEntity(e1);
            world.registerEntity(e2);
            
            // Save to map
            loader.saveWorldToMap('test-map', world);
            
            // Verify in database
            const repo = loader.entityRepository;
            expect(repo.exists('save-world-e1')).to.be.true;
            expect(repo.exists('save-world-e2')).to.be.true;
        });
        
        it('should not save root entity', () => {
            const e1 = EntityFactory.create(TestBox, b => b
                .withId('not-root')
                .override(TestPositionComponent, p => p.withX(0).withY(0))
            );
            world.registerEntity(e1);
            
            loader.saveWorldToMap('test-map', world);
            
            // Root entity should not be saved
            expect(loader.entityRepository.exists(world.getRoot().id)).to.be.false;
            expect(loader.entityRepository.exists('not-root')).to.be.true;
        });

        it('should persist root-parented entities under map scope when saving', () => {
            const mapScope = world.createScopeEntity(world.getRoot());
            const entity = EntityFactory.create(TestBox, b => b
                .withId('scoped-save')
                .override(TestPositionComponent, p => p.withX(64).withY(64))
            );
            world.registerEntity(entity, world.getRoot());

            loader.saveWorldToMap('test-map', world, mapScope);

            const rows = db.getEntitiesForMap('test-map');
            const row = rows.find((r) => r.id === 'scoped-save');
            expect(row).to.not.be.undefined;
            expect(row!.parent_id).to.equal(mapScope.id);
        });
    });

    describe('load into map scope', () => {
        it('should remap legacy root parents to target scope on load', async () => {
            const mapScope = world.createScopeEntity(world.getRoot());
            mapScope.registerProjection(new SpatialProjection(TestPositionComponent, 32));

            const repo = loader.entityRepository;
            const entity = EntityFactory.create(TestBox, b => b
                .withId('legacy-root-child')
                .override(TestPositionComponent, p => p.withX(32).withY(32))
            );
            world.registerEntity(entity, world.getRoot());
            repo.save(entity, 'test-map');

            await loader.load('test-map', world, mapScope);

            const loaded = world.getEntity('legacy-root-child')!;
            expect(loaded.getNearestScope().id).to.equal(mapScope.id);

            const spatial = mapScope.getProjection(SpatialProjection)!;
            expect(spatial.getEntitiesAt(32, 32).has('legacy-root-child')).to.be.true;
        });
    });
    
    describe('utility methods', () => {
        it('mapExists should check if map exists', () => {
            expect(loader.mapExists('test-map')).to.be.true;
            expect(loader.mapExists('nope')).to.be.false;
        });
        
        it('getMapInfo should return map metadata', () => {
            const info = loader.getMapInfo('test-map');
            
            expect(info).to.not.be.undefined;
            expect(info!.id).to.equal('test-map');
            expect(info!.name).to.equal('Test Map');
        });
        
        it('getAllMaps should return all maps', () => {
            db.createMap({ id: 'map-2', name: 'Second', bounds: { x: 0, y: 0, width: 100, height: 100 } });
            
            const maps = loader.getAllMaps();
            
            expect(maps).to.have.length(2);
            expect(maps.map(m => m.id)).to.include.members(['test-map', 'map-2']);
        });
    });
    
    describe('map switching', () => {
        it('should support loading different maps sequentially', async () => {
            // Create second map
            db.createMap({
                id: 'map-2',
                name: 'Second Map',
                bounds: { x: 0, y: 0, width: 500, height: 500 }
            });
            
            // Save entities to each map
            const repo = loader.entityRepository;
            
            const e1 = EntityFactory.create(TestBox, b => b
                .withId('map1-entity')
                .override(TestPositionComponent, p => p.withX(0).withY(0))
            );
            repo.save(e1, 'test-map');
            
            const e2 = EntityFactory.create(TestBox, b => b
                .withId('map2-entity')
                .override(TestPositionComponent, p => p.withX(0).withY(0))
            );
            repo.save(e2, 'map-2');
            
            // Load first map
            await loader.load('test-map', world);
            expect(world.getEntity('map1-entity')).to.not.be.undefined;
            expect(world.getEntity('map2-entity')).to.be.undefined;
            
            // Switch to second map
            await loader.unload('test-map', world);
            await loader.load('map-2', world);
            
            expect(world.getEntity('map1-entity')).to.be.undefined;
            expect(world.getEntity('map2-entity')).to.not.be.undefined;
        });
    });

    describe('map scope persistence', () => {
        it('should save and load scope components on mapScope', async () => {
            const mapScope = world.createScopeEntity(world.getRoot());
            mapScope.addComponent(new TestHealthComponent(55, 100));

            loader.saveWorldToMap('test-map', world, mapScope);

            const freshWorld = new World();
            const freshScope = freshWorld.createScopeEntity(freshWorld.getRoot());
            await loader.load('test-map', freshWorld, freshScope);

            const health = freshScope.getComponent(TestHealthComponent);
            expect(health).to.exist;
            expect(health!.current).to.equal(55);
            expect(health!.max).to.equal(100);
        });

        it('should exclude ScopeEntity from entity sync', () => {
            const mapScope = world.createScopeEntity(world.getRoot());
            mapScope.addComponent(new TestHealthComponent(10, 10));

            expect(() => loader.saveWorldToMap('test-map', world, mapScope)).to.not.throw();
        });

        it('hasScopeComponents returns false for maps without scope data', () => {
            expect(loader.hasScopeComponents('test-map')).to.be.false;
        });

        it('hasScopeComponents returns true after scope save', () => {
            const mapScope = world.createScopeEntity(world.getRoot());
            mapScope.addComponent(new TestHealthComponent(1, 1));
            loader.saveWorldToMap('test-map', world, mapScope);

            expect(loader.hasScopeComponents('test-map')).to.be.true;
        });
    });
});

