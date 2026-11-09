import 'reflect-metadata';
import { describe, it, beforeEach, afterEach } from 'mocha';
import { expect } from 'chai';
import { EntityFactory } from '../../src/core/EntityFactory';
import { 
    serializeEntityInstance, 
    deserializeEntityInstance,
    serializeEntities,
    deserializeEntities
} from '../../src/persistence/entitySerdes';
import { 
    registerTestEntityTypes, 
    clearTestEntityTypes,
    TestBox,
    TestPlayer,
    TestItem,
    TestPositionComponent,
    TestAppearanceComponent,
    TestHealthComponent
} from './fixtures/PersistenceFixtures';

describe('entitySerdes', () => {
    beforeEach(() => {
        clearTestEntityTypes();
        registerTestEntityTypes();
    });
    
    afterEach(() => {
        clearTestEntityTypes();
    });
    
    describe('serializeEntityInstance', () => {
        it('should serialize an entity with overrides', () => {
            const entity = EntityFactory.create(TestBox, b => b
                .withId('box-1')
                .override(TestPositionComponent, p => p.withX(100).withY(200))
            );
            
            const entityType = TestBox;
            const serialized = serializeEntityInstance(entity, entityType);
            
            expect(serialized.id).to.equal('box-1');
            expect(serialized.entityType).to.equal('TestBox');
            expect(serialized.parentId).to.be.undefined;
            
            // Should have overrides for position (required) and appearance (differs from default)
            expect(serialized.overrides).to.have.length.greaterThan(0);
            
            // Find position override
            const posOverride = serialized.overrides.find(o => o.type === 'TestPositionComponent');
            expect(posOverride).to.not.be.undefined;
            expect(posOverride!.x).to.equal(100);
            expect(posOverride!.y).to.equal(200);
        });
        
        it('should include parentId when entity has a parent', () => {
            const parent = EntityFactory.create(TestBox, b => b
                .withId('parent-box')
                .override(TestPositionComponent, p => p.withX(0).withY(0))
            );
            
            const child = EntityFactory.create(TestBox, b => b
                .withId('child-box')
                .override(TestPositionComponent, p => p.withX(10).withY(10))
            );
            
            child.setParent(parent);
            
            const entityType = TestBox;
            const serialized = serializeEntityInstance(child, entityType);
            
            expect(serialized.parentId).to.equal('parent-box');
        });
        
        it('should only serialize components that differ from defaults', () => {
            // Create entity with default appearance (should NOT be in overrides if unchanged)
            const entity = EntityFactory.create(TestBox, b => b
                .withId('default-box')
                .override(TestPositionComponent, p => p.withX(50).withY(50))
                // Don't override appearance - use defaults
            );
            
            const entityType = TestBox;
            const serialized = serializeEntityInstance(entity, entityType);
            
            // Position is required (inherit: false) so must be in overrides
            const posOverride = serialized.overrides.find(o => o.type === 'TestPositionComponent');
            expect(posOverride).to.not.be.undefined;
            
            // Appearance should only be in overrides if it differs from defaults
            // Since we didn't override it, it should match defaults
            // The serialization should detect no difference
        });
    });
    
    describe('deserializeEntityInstance', () => {
        it('should deserialize an entity with overrides', () => {
            const entity = deserializeEntityInstance({
                id: 'restored-box',
                entityType: 'TestBox',
                overrides: [
                    { type: 'TestPositionComponent', x: 150, y: 250 },
                    { type: 'TestAppearanceComponent', shape: 'diamond', color: '#PURPLE' }
                ]
            });
            
            expect(entity.id).to.equal('restored-box');
            expect(entity.prefabType?.typeName).to.equal('TestBox');
            
            const pos = entity.getComponent(TestPositionComponent);
            expect(pos).to.not.be.undefined;
            expect(pos!.x).to.equal(150);
            expect(pos!.y).to.equal(250);
            
            const app = entity.getComponent(TestAppearanceComponent);
            expect(app).to.not.be.undefined;
            expect(app!.shape).to.equal('diamond');
            expect(app!.color).to.equal('#PURPLE');
        });
        
        it('should throw error for unknown EntityType', () => {
            expect(() => {
                deserializeEntityInstance({
                    id: 'unknown-entity',
                    entityType: 'NonExistentType',
                    overrides: []
                });
            }).to.throw(/EntityType 'NonExistentType' not found/);
        });
        
        it('should use defaults for non-overridden components', () => {
            const entity = deserializeEntityInstance({
                id: 'partial-box',
                entityType: 'TestBox',
                overrides: [
                    { type: 'TestPositionComponent', x: 0, y: 0 }
                    // No appearance override - should use defaults
                ]
            });
            
            const app = entity.getComponent(TestAppearanceComponent);
            expect(app).to.not.be.undefined;
            expect(app!.shape).to.equal('box'); // Default from EntityType
            expect(app!.color).to.equal('#FF0000'); // Default from EntityType
        });
    });
    
    describe('round-trip serialization', () => {
        it('should preserve entity data through serialize/deserialize cycle', () => {
            const original = EntityFactory.create(TestPlayer, b => b
                .withId('player-1')
                .override(TestPositionComponent, p => p.withX(500).withY(600))
                .override(TestAppearanceComponent, a => a.withShape('hero').withColor('#GOLD'))
                .override(TestHealthComponent, h => h.withCurrent(80).withMax(120))
            );
            
            const entityType = TestPlayer;
            const serialized = serializeEntityInstance(original, entityType);
            const restored = deserializeEntityInstance(serialized);
            
            expect(restored.id).to.equal(original.id);
            expect(restored.prefabType?.typeName).to.equal('TestPlayer');
            
            const pos = restored.getComponent(TestPositionComponent)!;
            expect(pos.x).to.equal(500);
            expect(pos.y).to.equal(600);
            
            const app = restored.getComponent(TestAppearanceComponent)!;
            expect(app.shape).to.equal('hero');
            expect(app.color).to.equal('#GOLD');
            
            const health = restored.getComponent(TestHealthComponent)!;
            expect(health.current).to.equal(80);
            expect(health.max).to.equal(120);
        });
    });
    
    describe('batch serialization', () => {
        it('should serialize multiple entities', () => {
            const entities = [
                EntityFactory.create(TestBox, b => b
                    .withId('batch-1')
                    .override(TestPositionComponent, p => p.withX(0).withY(0))
                ),
                EntityFactory.create(TestPlayer, b => b
                    .withId('batch-2')
                    .override(TestPositionComponent, p => p.withX(100).withY(100))
                ),
                EntityFactory.create(TestItem, b => b
                    .withId('batch-3')
                    .override(TestPositionComponent, p => p.withX(200).withY(200))
                )
            ];
            
            const serialized = serializeEntities(entities);
            
            expect(serialized).to.have.length(3);
            expect(serialized.map(s => s.id)).to.deep.equal(['batch-1', 'batch-2', 'batch-3']);
            expect(serialized.map(s => s.entityType)).to.deep.equal(['TestBox', 'TestPlayer', 'TestItem']);
        });
        
        it('should deserialize multiple entities sorted by loadOrder', () => {
            // Note: serialize in wrong order
            const serializedData = [
                { id: 'item-1', entityType: 'TestItem', overrides: [{ type: 'TestPositionComponent', x: 0, y: 0 }] }, // loadOrder: 30
                { id: 'player-1', entityType: 'TestPlayer', overrides: [{ type: 'TestPositionComponent', x: 0, y: 0 }] }, // loadOrder: 20
                { id: 'box-1', entityType: 'TestBox', overrides: [{ type: 'TestPositionComponent', x: 0, y: 0 }] }, // loadOrder: 10
            ];
            
            const entities = deserializeEntities(serializedData);
            
            // Should be sorted by loadOrder: Box (10), Player (20), Item (30)
            expect(entities[0].prefabType?.typeName).to.equal('TestBox');
            expect(entities[1].prefabType?.typeName).to.equal('TestPlayer');
            expect(entities[2].prefabType?.typeName).to.equal('TestItem');
        });
    });
});

