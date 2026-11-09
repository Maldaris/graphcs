import { World, BaseEvent, BaseSystem, DirtyFlag, Entity } from "@src/index";
import { SystemFrequency } from "@src/core/SystemFrequency";
import { OperationExecutor } from "@src/core/SystemOperation";
/**
 * Helper type for entity references used in test fixtures
 */
export type EntityReferences = { [key: string]: Entity };

/**
 * Record a list of events for verification in tests
 */
class EventRecorderSystem extends BaseSystem {
    private events: BaseEvent[] = [];
    
    constructor() {
      super('event-recorder', -999, SystemFrequency.EVERY_TICK, DirtyFlag.NONE, ['*']);
    }
    
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    async handleEvent(event: BaseEvent, executor: OperationExecutor): Promise<void> {
      this.events.push(event);
      return Promise.resolve();
    }
    
    getEvents(): BaseEvent[] {
      return [...this.events];
    }
    
    clearEvents(): void {
      this.events = [];
    }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    async execute(entity: Entity, dt: number, executor: OperationExecutor): Promise<void> {
      return Promise.resolve();
    }
  }
  
  /**
   * Test fixture that provides helpers for testing
   */
  export interface TestFixture {
    world: World;
    entities: EntityReferences;
    eventRecorder: EventRecorderSystem;
    update(dt?: number): Promise<void>;
    getEvents(): BaseEvent[];
    clearEvents(): void;
  }
  
  /**
   * Create a test fixture with a world and helpful testing utilities
   */
  export function createTestFixture(worldData: { world: World, entities: EntityReferences }): TestFixture {
    const { world } = worldData;
    let entities = { ...worldData.entities };
    
    if ((world as unknown as { __testEntities?: EntityReferences }).__testEntities) {
        entities = { ...(world as unknown as { __testEntities?: EntityReferences }).__testEntities, ...entities };
    } else {
        const upsertChildren = (parent: Entity, children: Entity[]) => {
            children.forEach(child => {
                parent.addChild(child);
                entities[child.id] = child;
                if (child.children.size > 0) {
                    upsertChildren(child, Array.from(child.children.values()));
                }
                if (child.dirtyFlags !== DirtyFlag.NONE) {
                    parent.markChildDirty(child.dirtyFlags);
                }
            });
        }

        Object.values(entities).forEach((entity) => {
            upsertChildren(world.getRoot(), [entity]);
        });
    }

    // Add event recorder system
    const eventRecorder = new EventRecorderSystem();
    world.registerSystem(eventRecorder);
    
    return {
      world,
      entities,
      eventRecorder,
      
      // Helper to run world update
      async update(dt: number = 16): Promise<void> {
        await world.update(dt);
      },
      
      // Helper to get recorded events
      getEvents(): BaseEvent[] {
        return eventRecorder.getEvents();
      },
      
      // Helper to clear recorded events
      clearEvents(): void {
        eventRecorder.clearEvents();
      }
    };
  } 