import 'reflect-metadata';
import { Entity } from './Entity';
import { DirtyFlag } from './DirtyFlag';
import { BaseEvent, EventClass } from '../utils/EventTypes';
import { v4 as uuidv4 } from 'uuid';
import { SystemFrequency } from './SystemFrequency';
import { OperationExecutor } from './SystemOperation';
import { ProjectionClass } from '../projections/Projection';

/**
 * Event type subscription - either an EventClass or '*' for catch-all
 */
export type EventSubscription = EventClass | '*';

// ============================================
// System Side (Client/Server/Both)
// ============================================

/**
 * Defines which execution context(s) a system should run in.
 */
export enum SystemSide {
  /** System runs only on the server (authoritative) */
  SERVER = 'server',
  /** System runs only on the client (local effects, UI, etc.) */
  CLIENT = 'client',
  /** System runs on both client and server (prediction + authoritative) */
  BOTH = 'both',
}

const SYSTEM_SIDE_KEY = Symbol('graphcs:system_side');

/**
 * Decorator to mark which side(s) a system should run on.
 * 
 * @example
 * ```typescript
 * @Side(SystemSide.SERVER)
 * class BoxSpawningSystem extends BaseSystem { ... }
 * 
 * @Side(SystemSide.CLIENT)
 * class ParticleEffectSystem extends BaseSystem { ... }
 * 
 * @Side(SystemSide.BOTH) // Client prediction + server authoritative
 * class MovementSystem extends BaseSystem { ... }
 * ```
 */
export function Side(side: SystemSide): ClassDecorator {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  return function <T extends Function>(target: T): T {
    Reflect.defineMetadata(SYSTEM_SIDE_KEY, side, target);
    return target;
  };
}

/**
 * Get the execution side for a system class.
 * Returns BOTH if not explicitly decorated.
 */
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
export function getSystemSide(systemClass: Function): SystemSide {
  return Reflect.getMetadata(SYSTEM_SIDE_KEY, systemClass) ?? SystemSide.BOTH;
}

/**
 * Check if a system should run on the given side.
 */
export function shouldSystemRunOn(system: ISystem, currentSide: SystemSide): boolean {
  const systemSide = getSystemSide(system.constructor);
  return systemSide === SystemSide.BOTH || systemSide === currentSide;
}

/**
 * Interface for systems that process entities
 */
export interface ISystem {
  /**
   * Get the unique identifier for the system
   */
  get id(): string;
  
  /**
   * Get the priority of the system (lower numbers run first)
   */
  get priority(): number;
  
  /**
   * Get the frequency of the system execution (bitflag defining how often it runs)
   */
  get frequency(): number;
  
  /**
   * Get flags indicating which entity dirty states this system is interested in
   */
  get dirtyFlags(): DirtyFlag;

  /**
   * Get event classes this system wants to subscribe to.
   * Use EventClass references for type-safe subscriptions.
   */
  get eventTypes(): EventSubscription[];
  
  /**
   * Get the preferred projection class for this system (if any)
   * Systems that specify a projection will receive entities from that projection
   * rather than traversing the entity hierarchy
   */
  get preferredProjection(): ProjectionClass | null;
  
  /**
   * Process an entity and generate operations
   * @param entity The entity to process
   * @param dt Delta time in seconds since last update
   * @param executor Operation executor for queueing operations
   */
  execute(entity: Entity, dt: number, executor: OperationExecutor): Promise<void>;
  
  /**
   * Handle an event this system has subscribed to
   * @param event The event to handle
   * @param executor Operation executor for queueing operations
   */
  handleEvent(event: BaseEvent, executor: OperationExecutor): Promise<void>;
  
  /**
   * Called before entity processing begins for this tick.
   * Use this to reset per-tick state (e.g., collision pair tracking).
   * Optional - default implementation does nothing.
   */
  onTickStart?(): void;
  
  /**
   * Called after all entities have been processed for this tick.
   * Use this to emit aggregated events or perform cleanup.
   * Optional - default implementation does nothing.
   * @param executor Operation executor for queueing operations or events
   */
  afterExecute?(executor: OperationExecutor): Promise<void>;
  
  /**
   * Called once when a map is loaded, before the first tick.
   * Use this to initialize system state based on map data.
   * Optional - default implementation does nothing.
   * @param mapId The ID of the map being loaded
   * @param executor Operation executor for queueing operations
   */
  onMapLoad?(mapId: string, executor: OperationExecutor): Promise<void>;
  
  /**
   * Called once when a map is unloaded.
   * Use this to clean up system state related to the map.
   * Optional - default implementation does nothing.
   * @param mapId The ID of the map being unloaded
   * @param executor Operation executor for queueing operations
   */
  onMapUnload?(mapId: string, executor: OperationExecutor): Promise<void>;
  
  /**
   * Called once when the world initializes.
   * Use this for one-time setup that requires the world to be ready.
   * Optional - default implementation does nothing.
   * @param world The World instance (passed as unknown to avoid circular imports)
   */
  onWorldInit?(world: unknown): Promise<void>;
}

/**
 * Base class for systems with common functionality
 */
export abstract class BaseSystem implements ISystem {
  private _id: string;
  private _priority: number;
  private _frequency: number;
  private _dirtyFlags: DirtyFlag;
  private _eventTypes: EventSubscription[];
  private _preferredProjection: ProjectionClass | null;

  /**
   * Create a new system
   * @param id The system ID
   * @param priority The system priority (lower executes earlier)
   * @param frequency The system frequency (how often it runs)
   * @param dirtyFlags The dirty flags this system cares about
   * @param eventTypes The event classes this system handles
   * @param preferredProjection The preferred projection class (if any)
   */
  constructor(
    id: string,
    priority: number = 0,
    frequency: number = SystemFrequency.EVERY_TICK,
    dirtyFlags: DirtyFlag = DirtyFlag.NONE,
    eventTypes: EventSubscription[] = [],
    preferredProjection: ProjectionClass | null = null
  ) {
    this._id = id;
    this._priority = priority;
    this._frequency = frequency;
    this._dirtyFlags = dirtyFlags;
    this._eventTypes = eventTypes;
    this._preferredProjection = preferredProjection;
  }
  
  /**
   * Get the system identifier
   */
  get id(): string {
    return this._id;
  }
  
  /**
   * Get the system priority
   */
  get priority(): number {
    return this._priority;
  }
  
  /**
   * Get the system frequency
   */
  get frequency(): number {
    return this._frequency;
  }
  
  /**
   * Get the dirty flags this system cares about
   */
  get dirtyFlags(): DirtyFlag {
    return this._dirtyFlags;
  }
    
  /**
   * Get the event classes this system handles
   */
  get eventTypes(): EventSubscription[] {
    return this._eventTypes;
  }
  
  /**
   * Get the preferred projection class for this system
   */
  get preferredProjection(): ProjectionClass | null {
    return this._preferredProjection;
  }
  
  /**
   * Executes this system on an entity
   * @param entity The entity to process
   * @param dt The time delta in seconds
   * @param executor Operation executor for queueing operations
   */
  abstract execute(entity: Entity, dt: number, executor: OperationExecutor): Promise<void>;
  
  /**
   * Default event handler that does nothing
   * @param _event The event to handle
   * @param _executor Operation executor for queueing operations
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async handleEvent(event: BaseEvent, executor: OperationExecutor): Promise<void> {
    // Default implementation does nothing
    return Promise.resolve();
  }
  
  /**
   * Builder for creating systems in a fluent API style
   */
  static Builder = class SystemBuilder {
    public id: string;
    public priority: number = 0;
    public frequency: number = SystemFrequency.EVERY_TICK;
    public dirtyFlag: DirtyFlag = DirtyFlag.NONE;
    public eventTypes: EventSubscription[] = [];
    public preferredProjection: ProjectionClass | null = null;
    public executeFn?: (entity: Entity, dt: number, executor: OperationExecutor) => Promise<void>;
    public handleEventFn?: (event: BaseEvent, executor: OperationExecutor) => Promise<void>;
    
    constructor(id?: string) {
      this.id = id || `system-${uuidv4()}`;
    }
    
    /**
     * Set the system priority
     */
    withPriority(priority: number): this {
      this.priority = priority;
      return this;
    }
    
    /**
     * Set the system frequency
     */
    withFrequency(frequency: number): this {
      this.frequency = frequency;
      return this;
    }
    
    /**
     * Set the dirty flag that this system responds to
     */
    withDirtyFlag(flag: DirtyFlag): this {
      this.dirtyFlag = flag;
      return this;
    }
    
    /**
     * Set the event classes this system handles
     */
    withEventTypes(eventTypes: EventSubscription[]): this {
      this.eventTypes = eventTypes;
      return this;
    }
    
    /**
     * Set the preferred projection class for this system
     */
    withPreferredProjection(projectionClass: ProjectionClass | null): this {
      this.preferredProjection = projectionClass;
      return this;
    }
    
    /**
     * Set the execute function for this system
     */
    withExecute(fn: (entity: Entity, dt: number, executor: OperationExecutor) => Promise<void>): this {
      this.executeFn = fn;
      return this;
    }
    
    /**
     * Set the event handler function for this system
     */
    withEventHandler(fn: (event: BaseEvent, executor: OperationExecutor) => Promise<void>): this {
      this.handleEventFn = fn;
      return this;
    }
    
    /**
     * Build the system
     */
    build(): ISystem {
      const thisId = this.id;
      const thisPriority = this.priority;
      const thisFrequency = this.frequency;
      const thisDirtyFlag = this.dirtyFlag;
      const thisEventTypes = this.eventTypes;
      const thisPreferredProjection = this.preferredProjection;
      const execute = this.executeFn || (async () => Promise.resolve());
      const handleEvent = this.handleEventFn || (async () => Promise.resolve());
      
      return new class extends BaseSystem {
        constructor() {
          super(thisId, thisPriority, thisFrequency, thisDirtyFlag, thisEventTypes, thisPreferredProjection);
        }
        
        async execute(entity: Entity, dt: number, executor: OperationExecutor): Promise<void> {
          return execute(entity, dt, executor);
        }
        
        async handleEvent(event: BaseEvent, executor: OperationExecutor): Promise<void> {
          return handleEvent(event, executor);
        }
      }();
    }
  }
}

// TypeScript alias for the nested builder class
export type SystemBuilder = InstanceType<typeof BaseSystem.Builder>;
