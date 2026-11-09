import { describe, it, beforeEach } from 'mocha';
import { expect } from 'chai';
import { Entity } from '@src/core/Entity';
import { BaseComponent } from '@src/core/Component';
import { DirtyFlag } from '@src/core/DirtyFlag';
import { World } from '@src/core/World';
import {
    OperationFactory,
    OperationExecutor,
    SERVER_CONTEXT,
    createClientContext,
    MutatorResult,
    MutatorFunction,
} from '@src/core/SystemOperation';
import { OwnershipPresets } from '@src/core/Ownership';
import { ClientRefComponent } from '@src/components/ClientRef';
import { EntityType } from '@src/core/EntityType';
import { TestPositionComponentWithBuilder } from '../fixtures';

let prefabTestCounter = 0;
function uniquePrefabName(base: string): string {
    return `${base}_OpExec_${++prefabTestCounter}`;
}

// Test components
class TestPositionComponent extends BaseComponent {
    static readonly dirtyFlag = DirtyFlag.POSITION;
    static readonly ownership = OwnershipPresets.SERVER_AUTHORITATIVE;
    
    constructor(public x: number, public y: number) {
        super();
    }
}

class TestVelocityComponent extends BaseComponent {
    static readonly dirtyFlag = DirtyFlag.POSITION;
    static readonly ownership = OwnershipPresets.CLIENT_AUTHORITATIVE;
    
    constructor(public vx: number, public vy: number) {
        super();
    }
}

describe('OperationExecutor', () => {
    let world: World;
    let testEntity: Entity;
    
    beforeEach(() => {
        world = new World();
        testEntity = new Entity('test-entity');
        testEntity.addComponent(new TestPositionComponent(0, 0));
        testEntity.addComponent(new TestVelocityComponent(0, 0));
        world.registerEntity(testEntity);
    });
    
    describe('queueOperation()', () => {
        it('should queue an operation for later execution', async () => {
            const executor = new OperationExecutor(world, SERVER_CONTEXT);
            
            const operation = OperationFactory.updateComponent(
                testEntity.id,
                TestPositionComponent,
                (draft) => {
                    (draft as TestPositionComponent).x = 100;
                },
                DirtyFlag.POSITION
            );
            
            executor.queueOperation(operation);
            
            // Position should not have changed yet
            const posBefore = testEntity.getComponent(TestPositionComponent);
            expect(posBefore?.x).to.equal(0);
            
            // Execute the queued operations
            await executor.executeOperations();
            
            // Position should now be updated
            const posAfter = testEntity.getComponent(TestPositionComponent);
            expect(posAfter?.x).to.equal(100);
        });
        
        it('should queue multiple operations', async () => {
            const executor = new OperationExecutor(world, SERVER_CONTEXT);
            
            executor.queueOperation(OperationFactory.updateComponent(
                testEntity.id,
                TestPositionComponent,
                (draft) => { (draft as TestPositionComponent).x = 10; },
                DirtyFlag.POSITION
            ));
            
            executor.queueOperation(OperationFactory.updateComponent(
                testEntity.id,
                TestPositionComponent,
                (draft) => { (draft as TestPositionComponent).y = 20; },
                DirtyFlag.POSITION
            ));
            
            await executor.executeOperations();
            
            const pos = testEntity.getComponent(TestPositionComponent);
            expect(pos?.x).to.equal(10);
            expect(pos?.y).to.equal(20);
        });
    });
    
    describe('executeOperations()', () => {
        it('should return dirty entity map after execution', async () => {
            const executor = new OperationExecutor(world, SERVER_CONTEXT);
            
            executor.queueOperation(OperationFactory.updateComponent(
                testEntity.id,
                TestPositionComponent,
                (draft) => { (draft as TestPositionComponent).x = 50; },
                DirtyFlag.POSITION
            ));
            
            const dirtyMap = await executor.executeOperations();
            
            expect(dirtyMap.has(testEntity.id)).to.be.true;
            expect(dirtyMap.get(testEntity.id)).to.equal(DirtyFlag.POSITION);
        });
        
        it('should combine dirty flags from multiple operations on same entity', async () => {
            // Add a component with different dirty flag
            class TestMetadataComponent extends BaseComponent {
                static readonly dirtyFlag = DirtyFlag.METADATA;
                constructor(public name: string) { super(); }
            }
            testEntity.addComponent(new TestMetadataComponent('test'));
            
            const executor = new OperationExecutor(world, SERVER_CONTEXT);
            
            executor.queueOperation(OperationFactory.updateComponent(
                testEntity.id,
                TestPositionComponent,
                (draft) => { (draft as TestPositionComponent).x = 50; },
                DirtyFlag.POSITION
            ));
            
            executor.queueOperation(OperationFactory.updateComponent(
                testEntity.id,
                TestMetadataComponent,
                (draft) => { (draft as TestMetadataComponent).name = 'updated'; },
                DirtyFlag.METADATA
            ));
            
            const dirtyMap = await executor.executeOperations();
            
            const flags = dirtyMap.get(testEntity.id);
            expect(flags! & DirtyFlag.POSITION).to.not.equal(0);
            expect(flags! & DirtyFlag.METADATA).to.not.equal(0);
        });
    });
    
    describe('UpdateComponentOperation', () => {
        it('should update component using immer draft', async () => {
            const executor = new OperationExecutor(world, SERVER_CONTEXT);
            
            const operation = OperationFactory.updateComponent(
                testEntity.id,
                TestPositionComponent,
                (draft) => {
                    const pos = draft as TestPositionComponent;
                    pos.x = 100;
                    pos.y = 200;
                },
                DirtyFlag.POSITION
            );
            
            executor.queueOperation(operation);
            await executor.executeOperations();
            
            const pos = testEntity.getComponent(TestPositionComponent);
            expect(pos?.x).to.equal(100);
            expect(pos?.y).to.equal(200);
        });
        
        it('should fail gracefully for non-existent entity', async () => {
            const executor = new OperationExecutor(world, SERVER_CONTEXT);
            
            const operation = OperationFactory.updateComponent(
                'non-existent',
                TestPositionComponent,
                (draft) => { (draft as TestPositionComponent).x = 100; },
                DirtyFlag.POSITION
            );
            
            executor.queueOperation(operation);
            const results = await executor.executeOperations();
            
            // Should not throw, but should not update anything
            expect(results.size).to.equal(0);
        });
        
        it('should fail gracefully for non-existent component', async () => {
            class NonExistentComponent extends BaseComponent {
                constructor() { super(); }
            }
            
            const executor = new OperationExecutor(world, SERVER_CONTEXT);
            
            const operation = OperationFactory.updateComponent(
                testEntity.id,
                NonExistentComponent,
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                (draft) => {},
                DirtyFlag.METADATA
            );
            
            executor.queueOperation(operation);
            const results = await executor.executeOperations();
            
            // Should not crash
            expect(results.size).to.equal(0);
        });
    });
    
    describe('AddComponentOperation', () => {
        it('should add a new component to entity', async () => {
            class NewComponent extends BaseComponent {
                static readonly dirtyFlag = DirtyFlag.METADATA;
                constructor(public value: number) { super(); }
            }
            
            const executor = new OperationExecutor(world, SERVER_CONTEXT);
            
            const operation = OperationFactory.addComponent(
                testEntity.id,
                new NewComponent(42),
                DirtyFlag.METADATA
            );
            
            executor.queueOperation(operation);
            await executor.executeOperations();
            
            const comp = testEntity.getComponent(NewComponent);
            expect(comp).to.not.be.undefined;
            expect(comp?.value).to.equal(42);
        });
    });
    
    describe('RemoveComponentOperation', () => {
        it('should remove component from entity', async () => {
            const executor = new OperationExecutor(world, SERVER_CONTEXT);
            
            expect(testEntity.hasComponent(TestVelocityComponent)).to.be.true;
            
            const operation = OperationFactory.removeComponent(
                testEntity.id,
                TestVelocityComponent,
                DirtyFlag.POSITION
            );
            
            executor.queueOperation(operation);
            await executor.executeOperations();
            
            expect(testEntity.hasComponent(TestVelocityComponent)).to.be.false;
        });
    });

    describe('CreateEntityOperation', () => {
        it('should create entity with auto-generated ID when entityId is undefined', async () => {
            const executor = new OperationExecutor(world, SERVER_CONTEXT);
            
            const operation = OperationFactory.createEntity(
                undefined, // Auto-generate ID
                [new TestPositionComponent(100, 200)],
                undefined, // No parent
                DirtyFlag.ALL
            );
            
            executor.queueOperation(operation);
            const results = await executor.executeOperations();
            
            // Should have created an entity
            expect(results.size).to.equal(1);
            
            // Get the created entity ID from results
            const createdEntityId = Array.from(results.keys())[0];
            expect(createdEntityId).to.be.a('string');
            expect(createdEntityId.length).to.be.greaterThan(0);
            
            // Entity should exist in world
            const createdEntity = world.getEntity(createdEntityId);
            expect(createdEntity).to.not.be.undefined;
            expect(createdEntity?.getComponent(TestPositionComponent)?.x).to.equal(100);
        });

        it('should create entity with specified entityId', async () => {
            const executor = new OperationExecutor(world, SERVER_CONTEXT);
            const customId = 'my-custom-entity-id';
            
            const operation = OperationFactory.createEntity(
                customId, // Specific ID
                [new TestPositionComponent(50, 75)],
                undefined, // No parent
                DirtyFlag.ALL
            );
            
            executor.queueOperation(operation);
            const results = await executor.executeOperations();
            
            // Should have created entity with the specified ID
            expect(results.has(customId)).to.be.true;
            
            // Entity should exist with exact ID
            const createdEntity = world.getEntity(customId);
            expect(createdEntity).to.not.be.undefined;
            expect(createdEntity?.id).to.equal(customId);
            expect(createdEntity?.getComponent(TestPositionComponent)?.x).to.equal(50);
            expect(createdEntity?.getComponent(TestPositionComponent)?.y).to.equal(75);
        });

        it('should create entity with parent when parentId is specified', async () => {
            const executor = new OperationExecutor(world, SERVER_CONTEXT);
            const childId = 'child-entity';
            
            const operation = OperationFactory.createEntity(
                childId,
                [new TestPositionComponent(10, 20)],
                testEntity.id, // Parent is testEntity
                DirtyFlag.ALL
            );
            
            executor.queueOperation(operation);
            await executor.executeOperations();
            
            const childEntity = world.getEntity(childId);
            expect(childEntity).to.not.be.undefined;
            expect(childEntity?.parent?.id).to.equal(testEntity.id);
        });

        it('should mark created entity as dirty with specified flags', async () => {
            const executor = new OperationExecutor(world, SERVER_CONTEXT);
            const entityId = 'dirty-test-entity';
            
            const operation = OperationFactory.createEntity(
                entityId,
                [new TestPositionComponent(0, 0)],
                undefined,
                DirtyFlag.POSITION | DirtyFlag.METADATA
            );
            
            executor.queueOperation(operation);
            await executor.executeOperations();
            
            const createdEntity = world.getEntity(entityId);
            expect(createdEntity).to.not.be.undefined;
            expect(createdEntity!.dirtyFlags & DirtyFlag.POSITION).to.not.equal(0);
            expect(createdEntity!.dirtyFlags & DirtyFlag.METADATA).to.not.equal(0);
        });

        it('should set prefabType when creating entity from prefab token', async () => {
            const executor = new OperationExecutor(world, SERVER_CONTEXT);

            const pickaxeType = EntityType.Builder.create()
                .withTypeName(uniquePrefabName('Pickaxe'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), true)
                .register();

            const scannerType = EntityType.Builder.create()
                .withTypeName(uniquePrefabName('Scanner'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), true)
                .register();

            const entityId = 'prefab-pickaxe-entity';
            const operation = OperationFactory.createEntity(
                entityId,
                pickaxeType,
                b => b.override(TestPositionComponentWithBuilder, p => p.withX(10).withY(20)),
                undefined,
                DirtyFlag.ALL
            );

            executor.queueOperation(operation);
            await executor.executeOperations();

            const createdEntity = world.getEntity(entityId);
            expect(createdEntity).to.not.be.undefined;
            expect(createdEntity!.isPrefab(pickaxeType)).to.be.true;
            expect(createdEntity!.isPrefab(scannerType)).to.be.false;
            expect(createdEntity!.prefabType).to.equal(pickaxeType);
        });
    });
});

describe('World.queueOperation()', () => {
    let world: World;
    let testEntity: Entity;
    
    beforeEach(() => {
        world = new World();
        testEntity = new Entity('test-entity');
        testEntity.addComponent(new TestPositionComponent(0, 0));
        world.createEntity(testEntity);
    });
    
    it('should queue operation for next update cycle', async () => {
        const operation = OperationFactory.updateComponent(
            testEntity.id,
            TestPositionComponent,
            (draft) => {
                (draft as TestPositionComponent).x = 999;
            },
            DirtyFlag.POSITION
        );
        
        world.queueOperation(operation);
        
        // Position should not have changed yet
        const posBefore = testEntity.getComponent(TestPositionComponent);
        expect(posBefore?.x).to.equal(0);
        
        // Run world update
        await world.update(16);
        
        // Position should now be updated
        const posAfter = testEntity.getComponent(TestPositionComponent);
        expect(posAfter?.x).to.equal(999);
    });
    
    it('should mark entity dirty after operation executes', async () => {
        // Clear any initial dirty flags
        testEntity.clearDirty(DirtyFlag.ALL);
        expect(testEntity.dirtyFlags).to.equal(0);
        
        const operation = OperationFactory.updateComponent(
            testEntity.id,
            TestPositionComponent,
            (draft) => {
                (draft as TestPositionComponent).x = 100;
            },
            DirtyFlag.POSITION
        );
        
        world.queueOperation(operation);
        await world.update(16);
        
        // Entity should now have POSITION dirty flag set
        expect(testEntity.dirtyFlags & DirtyFlag.POSITION).to.not.equal(0);
    });
    
    it('should process multiple queued operations in order', async () => {
        const results: number[] = [];
        
        world.queueOperation(OperationFactory.updateComponent(
            testEntity.id,
            TestPositionComponent,
            (draft) => {
                const pos = draft as TestPositionComponent;
                results.push(pos.x); // Should be 0
                pos.x = 1;
            },
            DirtyFlag.POSITION
        ));
        
        world.queueOperation(OperationFactory.updateComponent(
            testEntity.id,
            TestPositionComponent,
            (draft) => {
                const pos = draft as TestPositionComponent;
                results.push(pos.x); // Should be 1
                pos.x = 2;
            },
            DirtyFlag.POSITION
        ));
        
        await world.update(16);
        
        expect(results).to.deep.equal([0, 1]);
        expect(testEntity.getComponent(TestPositionComponent)?.x).to.equal(2);
    });
    
    it('should clear pending operations after processing', async () => {
        world.queueOperation(OperationFactory.updateComponent(
            testEntity.id,
            TestPositionComponent,
            (draft) => { (draft as TestPositionComponent).x = 50; },
            DirtyFlag.POSITION
        ));
        
        await world.update(16);
        expect(testEntity.getComponent(TestPositionComponent)?.x).to.equal(50);
        
        // Clear dirty flags
        testEntity.clearDirty(DirtyFlag.ALL);
        
        // Second update should not re-execute the operation
        await world.update(16);
        
        // Value should still be 50, not re-processed
        expect(testEntity.getComponent(TestPositionComponent)?.x).to.equal(50);
    });
    
    it('should process operations before systems execute', async () => {
        let systemSawValue: number | undefined;
        
        // Register a system that will read the position
        const testSystem = {
            id: 'test-system',
            priority: 0,
            frequency: 1, // EVERY_TICK
            dirtyFlags: DirtyFlag.ALL,
            eventTypes: [],
            preferredProjection: null,
            execute: async (entity: Entity) => {
                if (entity.id === testEntity.id) {
                    systemSawValue = entity.getComponent(TestPositionComponent)?.x;
                }
            },
            handleEvent: async () => {},
        };
        
        world.registerSystem(testSystem);
        
        // Queue an operation to set x = 777
        world.queueOperation(OperationFactory.updateComponent(
            testEntity.id,
            TestPositionComponent,
            (draft) => { (draft as TestPositionComponent).x = 777; },
            DirtyFlag.POSITION
        ));
        
        await world.update(16);
        
        // System should have seen the updated value
        expect(systemSawValue).to.equal(777);
    });
});

describe('NetworkMutatorOperation', () => {
    // Component with mutator-compatible static methods for testing.
    // NOTE: No @NetworkMutator() decorators here because graphcs doesn't depend on autoserdes.
    // These tests verify the OperationExecutor's mutator execution logic in isolation.
    // The full decorator → registry → lookup flow is tested in autoserdes package.
    class MutatorTestComponent extends BaseComponent {
        static readonly dirtyFlag = DirtyFlag.POSITION;
        static readonly ownership = OwnershipPresets.CLIENT_AUTHORITATIVE;
        
        constructor(public value: number) {
            super();
        }
        
        // Mutator: validates and sets value
        static setValue(draft: MutatorTestComponent, newValue: number): MutatorResult {
            const maxValue = 100;
            if (newValue > maxValue) {
                return { success: false, reason: `value ${newValue} exceeds max ${maxValue}` };
            }
            draft.value = newValue;
            return { success: true };
        }
        
        // Mutator: resets value to zero
        static reset(draft: MutatorTestComponent): MutatorResult {
            draft.value = 0;
            return { success: true };
        }
    }
    
    let world: World;
    let testEntity: Entity;
    const clientId = 'test-client-123';
    
    beforeEach(() => {
        world = new World();
        testEntity = new Entity('test-entity');
        testEntity.addComponent(
            ClientRefComponent.Builder.create()
                .withClientId(clientId)
                .build()
        );
        testEntity.addComponent(new MutatorTestComponent(50));
        world.registerEntity(testEntity);
    });
    
    describe('successful mutation', () => {
        it('should execute mutator and update component', async () => {
            const clientContext = createClientContext(clientId, 'production');
            const executor = new OperationExecutor(world, clientContext);
            
            const operation = OperationFactory.networkMutator(
                testEntity.id,
                'MutatorTestComponent',
                'setValue',
                MutatorTestComponent.setValue as MutatorFunction,
                [75],
                MutatorTestComponent.dirtyFlag,
                clientContext
            );
            
            executor.queueOperation(operation);
            const results = await executor.executeOperations();
            
            const component = testEntity.getComponent(MutatorTestComponent);
            expect(component?.value).to.equal(75);
            expect(results.has(testEntity.id)).to.be.true;
        });
        
        it('should execute parameterless mutator', async () => {
            const clientContext = createClientContext(clientId, 'production');
            const executor = new OperationExecutor(world, clientContext);
            
            // Start with value 50
            expect(testEntity.getComponent(MutatorTestComponent)?.value).to.equal(50);
            
            const operation = OperationFactory.networkMutator(
                testEntity.id,
                'MutatorTestComponent',
                'reset',
                MutatorTestComponent.reset as MutatorFunction,
                [],
                MutatorTestComponent.dirtyFlag,
                clientContext
            );
            
            executor.queueOperation(operation);
            await executor.executeOperations();
            
            const component = testEntity.getComponent(MutatorTestComponent);
            expect(component?.value).to.equal(0);
        });
    });
    
    describe('failed mutation', () => {
        it('should reject mutation that fails validation', async () => {
            const clientContext = createClientContext(clientId, 'production');
            const executor = new OperationExecutor(world, clientContext);
            
            const operation = OperationFactory.networkMutator(
                testEntity.id,
                'MutatorTestComponent',
                'setValue',
                MutatorTestComponent.setValue as MutatorFunction,
                [200], // exceeds max of 100
                MutatorTestComponent.dirtyFlag,
                clientContext
            );
            
            executor.queueOperation(operation);
            const results = await executor.executeOperations();
            
            // Component should be unchanged
            const component = testEntity.getComponent(MutatorTestComponent);
            expect(component?.value).to.equal(50);
            
            // Should not be marked dirty (failed operation)
            expect(results.has(testEntity.id)).to.be.false;
        });
        
        it('should fail for non-existent entity', async () => {
            const clientContext = createClientContext(clientId, 'production');
            const executor = new OperationExecutor(world, clientContext);
            
            const operation = OperationFactory.networkMutator(
                'non-existent-entity',
                'MutatorTestComponent',
                'setValue',
                MutatorTestComponent.setValue as MutatorFunction,
                [75],
                MutatorTestComponent.dirtyFlag,
                clientContext
            );
            
            executor.queueOperation(operation);
            const results = await executor.executeOperations();
            
            expect(results.size).to.equal(0);
        });
        
        it('should fail for non-existent component', async () => {
            const clientContext = createClientContext(clientId, 'production');
            const executor = new OperationExecutor(world, clientContext);
            
            const operation = OperationFactory.networkMutator(
                testEntity.id,
                'NonExistentComponent',
                'setValue',
                MutatorTestComponent.setValue as MutatorFunction,
                [75],
                MutatorTestComponent.dirtyFlag,
                clientContext
            );
            
            executor.queueOperation(operation);
            const results = await executor.executeOperations();
            
            expect(results.size).to.equal(0);
        });
    });
    
    describe('ownership validation', () => {
        it('should allow owning client to mutate', async () => {
            const clientContext = createClientContext(clientId, 'production');
            const executor = new OperationExecutor(world, clientContext);
            
            const operation = OperationFactory.networkMutator(
                testEntity.id,
                'MutatorTestComponent',
                'setValue',
                MutatorTestComponent.setValue as MutatorFunction,
                [75],
                MutatorTestComponent.dirtyFlag,
                clientContext
            );
            
            executor.queueOperation(operation);
            await executor.executeOperations();
            
            expect(testEntity.getComponent(MutatorTestComponent)?.value).to.equal(75);
        });
        
        it('should reject non-owner client mutation in development', async () => {
            const wrongClientContext = createClientContext('wrong-client', 'development');
            const executor = new OperationExecutor(world, wrongClientContext);
            
            const operation = OperationFactory.networkMutator(
                testEntity.id,
                'MutatorTestComponent',
                'setValue',
                MutatorTestComponent.setValue as MutatorFunction,
                [75],
                MutatorTestComponent.dirtyFlag,
                wrongClientContext
            );
            
            executor.queueOperation(operation);
            
            try {
                await executor.executeOperations();
                expect.fail('Should have thrown');
            } catch (error) {
                expect((error as Error).message).to.include('Write authority violation');
            }
            
            // Component should be unchanged
            expect(testEntity.getComponent(MutatorTestComponent)?.value).to.equal(50);
        });
        
        it('should silently reject non-owner client mutation in production', async () => {
            const wrongClientContext = createClientContext('wrong-client', 'production');
            const executor = new OperationExecutor(world, wrongClientContext);
            
            const operation = OperationFactory.networkMutator(
                testEntity.id,
                'MutatorTestComponent',
                'setValue',
                MutatorTestComponent.setValue as MutatorFunction,
                [75],
                MutatorTestComponent.dirtyFlag,
                wrongClientContext
            );
            
            executor.queueOperation(operation);
            const results = await executor.executeOperations();
            
            // Component should be unchanged
            expect(testEntity.getComponent(MutatorTestComponent)?.value).to.equal(50);
            expect(results.size).to.equal(0);
        });
        
        it('should allow server to mutate client-owned component', async () => {
            const executor = new OperationExecutor(world, SERVER_CONTEXT);
            
            const operation = OperationFactory.networkMutator(
                testEntity.id,
                'MutatorTestComponent',
                'setValue',
                MutatorTestComponent.setValue as MutatorFunction,
                [99],
                MutatorTestComponent.dirtyFlag,
                SERVER_CONTEXT
            );
            
            executor.queueOperation(operation);
            await executor.executeOperations();
            
            expect(testEntity.getComponent(MutatorTestComponent)?.value).to.equal(99);
        });
    });
});

