import { produce, Draft, immerable } from "immer";
import { Entity } from "./Entity";
import { BaseComponent } from "./Component";
import { EntityId } from "../utils/EntityId";
import { DirtyFlag } from "./DirtyFlag";
import { WriteAuthority, ComponentOwnership, DEFAULT_OWNERSHIP } from "./Ownership";
import { ClientRefComponent } from "../components/ClientRef";
import { Projection, ProjectionClass } from "../projections/Projection";
import { BaseEvent } from "../utils/EventTypes";
import { SerializablePrimitive, MutatorArgs } from "../serialization/types";
import { ComponentRemovedEvent } from "./WorldEvents";
import type { Scheduler } from "./scheduler";
import { EntityType } from "./EntityType";
import { EntityInstanceBuilder } from "./EntityFactory";

/**
 * Safe wrapper around Immer's produce() that provides consistent error handling.
 * 
 * Catches and logs Immer-specific errors with context before rethrowing.
 * Common Immer errors include:
 * - MapSet plugin not loaded (for Map/Set fields)
 * - Patches plugin not loaded (if using patches)
 * - Attempting to modify frozen state
 * 
 * @param base The base state to produce from
 * @param recipe The recipe function that modifies the draft
 * @param context Description for error messages (e.g., component class name)
 * @returns The new immutable state
 */
function safeImmerProduce<T>(
  base: T,
  recipe: (draft: T) => void,
  context: string
): T {
  try {
    return produce(base, recipe);
  } catch (err) {
    // Check for common Immer configuration errors
    const errorMessage = err instanceof Error ? err.message : String(err);
    
    if (errorMessage.includes('MapSet')) {
      console.error(
        `[Immer] MapSet plugin error while updating ${context}. ` +
        `Ensure enableMapSet() is called. Error:`, err
      );
    } else if (errorMessage.includes('Patches')) {
      console.error(
        `[Immer] Patches plugin error while updating ${context}. ` +
        `Ensure enablePatches() is called. Error:`, err
      );
    } else if (errorMessage.includes('frozen') || errorMessage.includes('immutable')) {
      console.error(
        `[Immer] Attempted to modify frozen/immutable state in ${context}. ` +
        `This usually means modifying state outside of a produce() call. Error:`, err
      );
    } else {
      console.error(
        `[Immer] Error while updating ${context}:`, err
      );
    }
    
    // Always rethrow to preserve error handling semantics
    throw err;
  }
}

/**
 * Type for component class constructors.
 * Used to reference component types in a type-safe way.
 */
type ComponentClassRef<T extends BaseComponent = BaseComponent> = { name: string; prototype: T };

/**
 * Context for operation execution.
 * Provides information about who is performing the operation for ownership validation.
 */
export type OperationContext = {
  /** Whether this operation is being executed by the server */
  isServer: boolean;
  /** The client ID performing this operation (undefined for server operations) */
  clientId?: string;
  /** Environment mode - controls validation strictness */
  environment: 'development' | 'production';
};

/**
 * Default operation context for server-side operations
 */
export const SERVER_CONTEXT: OperationContext = {
  isServer: true,
  clientId: undefined,
  environment: 'production',
};

/**
 * Create a client operation context
 */
export function createClientContext(
  clientId: string, 
  environment: 'development' | 'production' = 'production'
): OperationContext {
  return {
    isServer: false,
    clientId,
    environment,
  };
}

/**
 * Operation types that systems can perform
 */
export enum OperationType {
  UPDATE_COMPONENT = "update_component",
  ADD_COMPONENT = "add_component",
  REMOVE_COMPONENT = "remove_component",
  MOVE_ENTITY = "move_entity",
  CREATE_ENTITY = "create_entity",
  DELETE_ENTITY = "delete_entity",
  CUSTOM = "custom",
  /** Network mutator operation - executes a registered mutator on a component */
  NETWORK_MUTATOR = "network_mutator",
  /** 
   * Mutator operation - executes a registered mutator by reference.
   * This is the unified, serializable operation type for component mutations.
   * The mutator function is resolved at execution time from SerializationRegistry.
   */
  MUTATOR = "mutator",
}

/**
 * Status of a system operation
 */
export enum OperationStatus {
  PENDING = "pending", // Not yet started
  RUNNING = "running", // Currently executing
  COMPLETED = "completed", // Successfully completed
  FAILED = "failed", // Failed with an error
  DEFERRED = "deferred", // Postponed to a future update
}

/**
 * Result of a system operation
 */
export interface OperationResult {
  status: OperationStatus;
  entityIds: EntityId[]; // Entities affected by this operation
  dirtyFlags: DirtyFlag; // Dirty flags to set on affected entities
  error?: Error; // Error if operation failed
  deferReason?: string; // Reason if operation was deferred
}

/**
 * Base interface for all system operations
 */
export interface BaseOperation {
  id: string; // Unique identifier for this operation
  type: OperationType; // Type of operation
  entityIds: EntityId[]; // Entities this operation will affect
  dirtyFlags: DirtyFlag; // Dirty flags to set after operation
  status: OperationStatus; // Current status
  priority: number; // Execution priority (lower executes first)
  timestamp: number; // When the operation was created
  timeoutMs?: number; // Optional timeout in milliseconds
  context?: OperationContext; // Optional context for ownership validation (defaults to executor's context)
  execute(): Promise<OperationResult>; // Execute this operation
}

/**
 * Update a component's data
 */
export interface UpdateComponentOperation extends BaseOperation {
  type: OperationType.UPDATE_COMPONENT;
  entityId: EntityId;
  componentClass: ComponentClassRef;
  updateFn: (component: Draft<BaseComponent>) => void;
}

/**
 * Add a component to an entity
 */
export interface AddComponentOperation extends BaseOperation {
  type: OperationType.ADD_COMPONENT;
  entityId: EntityId;
  component: BaseComponent;
}

/**
 * Remove a component from an entity
 */
export interface RemoveComponentOperation extends BaseOperation {
  type: OperationType.REMOVE_COMPONENT;
  entityId: EntityId;
  componentClass: ComponentClassRef;
}

/**
 * Move an entity to a new parent
 */
export interface MoveEntityOperation extends BaseOperation {
  type: OperationType.MOVE_ENTITY;
  entityId: EntityId;
  newParentId: EntityId;
}

/**
 * Create a new entity
 */
export interface CreateEntityOperation extends BaseOperation {
  type: OperationType.CREATE_ENTITY;
  entityId?: EntityId;
  parentId?: EntityId;
  components?: BaseComponent[];
  prefabType?: EntityType;
  configure?: (builder: EntityInstanceBuilder) => EntityInstanceBuilder;
  initializer?: (entity: Draft<Entity>) => void;
}

/**
 * Delete an entity
 */
export interface DeleteEntityOperation extends BaseOperation {
  type: OperationType.DELETE_ENTITY;
  entityId: EntityId;
}

/**
 * Custom operation with user-defined execution
 */
export interface CustomOperation extends BaseOperation {
  type: OperationType.CUSTOM;
  executeFn: (world: EntityLifecycleManager) => Promise<OperationResult>;
}

/**
 * Result type for mutator execution.
 * Mutators return this to indicate success or failure with an optional reason.
 */
export type MutatorResult = 
  | { success: true }
  | { success: false; reason: string };

/**
 * Type signature for a mutator function.
 * Receives a draft of the component (for Immer mutation) and serializable arguments.
 * Args are constrained to SerializablePrimitive to ensure they can cross worker/network boundaries.
 */
export type MutatorFunction<T extends BaseComponent = BaseComponent> = 
  (draft: T, ...args: SerializablePrimitive[]) => MutatorResult;

/**
 * Network mutator operation - executes a registered mutator on a component.
 * These operations are created from network messages and processed through
 * the standard operation execution pipeline.
 * 
 * @deprecated Use MutatorOperation instead. NetworkMutatorOperation will be removed
 * once all callsites are migrated to the unified mutator pattern.
 */
export interface NetworkMutatorOperation extends BaseOperation {
  type: OperationType.NETWORK_MUTATOR;
  /** Target entity ID */
  entityId: EntityId;
  /** Component type name (e.g., 'VelocityComponent') */
  componentType: string;
  /** Mutator method name (e.g., 'setVelocity') */
  mutatorName: string;
  /** The mutator function to execute (looked up from registry) */
  mutatorFn: MutatorFunction;
  /** Arguments to pass to the mutator - must be serializable */
  args: MutatorArgs;
  /** Client tick when mutation was created (for debugging/future rollback) */
  clientTick?: number;
}

/**
 * Mutator operation - executes a registered mutator by reference.
 * 
 * This is the unified, serializable operation type for all component mutations.
 * Unlike UpdateComponentOperation (which uses closures), MutatorOperation stores
 * only serializable data - the mutator function is resolved at execution time
 * from the SerializationRegistry using (componentType, mutatorName) as the key.
 * 
 * This design enables:
 * - Worker thread parallelism (operations can be sent across thread boundaries)
 * - Network transmission (operations can be serialized for client-server sync)
 * - Operation logging/replay (operations are pure data)
 * 
 * @example
 * ```typescript
 * const op = OperationFactory.mutate(
 *   entity.id,
 *   PositionComponent,
 *   'setPosition',  // Mutator name - resolved at execution time
 *   [100, 200],     // Serializable args
 *   DirtyFlag.POSITION
 * );
 * ```
 */
export interface MutatorOperation extends BaseOperation {
  type: OperationType.MUTATOR;
  /** Target entity ID */
  entityId: EntityId;
  /** Component type name (e.g., 'PositionComponent') - part of composite key */
  componentType: string;
  /** Mutator method name (e.g., 'setPosition') - part of composite key */
  mutatorName: string;
  /** Arguments to pass to the mutator - must be SerializablePrimitive[] */
  args: MutatorArgs;
}

/**
 * Union type of all operation types
 */
export type SystemOperation =
  | UpdateComponentOperation
  | AddComponentOperation
  | RemoveComponentOperation
  | MoveEntityOperation
  | CreateEntityOperation
  | DeleteEntityOperation
  | CustomOperation
  | NetworkMutatorOperation
  | MutatorOperation;

/**
 * Factory for creating system operations
 */
export class OperationFactory {
  private static nextId = 1;

  private static generateId(): string {
    return `op-${this.nextId++}`;
  }

  /**
   * Create an operation to update a component.
   * 
   * @param entityId The entity ID to update
   * @param componentClass The component class to update
   * @param updateFn Function that mutates the component draft
   * @param dirtyFlags Dirty flags to set after update
   * 
   * @example
   * ```typescript
   * const operation = OperationFactory.updateComponent(
   *   entity.id,
   *   PositionComponent,
   *   (pos) => { pos.x = 100; pos.y = 200; },
   *   DirtyFlag.POSITION
   * );
   * ```
   */
  static updateComponent<T extends BaseComponent>(
    entityId: EntityId,
    componentClass: ComponentClassRef<T>,
    updateFn: (component: Draft<T>) => void,
    dirtyFlags: DirtyFlag
  ): UpdateComponentOperation {
    return {
      id: this.generateId(),
      type: OperationType.UPDATE_COMPONENT,
      entityIds: [entityId],
      entityId,
      componentClass,
      updateFn: updateFn as (component: Draft<BaseComponent>) => void,
      dirtyFlags,
      status: OperationStatus.PENDING,
      priority: 0,
      timestamp: Date.now(),
      context: undefined, // Can be set by caller for ownership validation
      async execute(): Promise<OperationResult> {
        // Implementation provided by OperationExecutor
        return {
          status: OperationStatus.PENDING,
          entityIds: this.entityIds,
          dirtyFlags: this.dirtyFlags,
        };
      },
    };
  }

  /**
   * Create an operation to update a component on multiple entities.
   */
  static updateComponentWithMultipleEntities<T extends BaseComponent>(
    entityIds: EntityId[],
    componentClass: ComponentClassRef<T>,
    updateFn: (component: Draft<T>) => void,
    dirtyFlags: DirtyFlag
  ): UpdateComponentOperation {
    return {
      ...OperationFactory.updateComponent(
        entityIds[0],
        componentClass,
        updateFn,
        dirtyFlags
      ),
      entityIds,
    };
  }

  /**
   * Create an operation to add a component to an entity
   */
  static addComponent(
    entityId: EntityId,
    component: BaseComponent,
    dirtyFlags: DirtyFlag
  ): AddComponentOperation {
    return {
      id: this.generateId(),
      type: OperationType.ADD_COMPONENT,
      entityIds: [entityId],
      entityId,
      component,
      dirtyFlags,
      status: OperationStatus.PENDING,
      priority: 0,
      timestamp: Date.now(),
      async execute(): Promise<OperationResult> {
        // Implementation provided by OperationExecutor
        return {
          status: OperationStatus.PENDING,
          entityIds: this.entityIds,
          dirtyFlags: this.dirtyFlags,
        };
      },
    };
  }


  /**
   * Create an operation to remove a component from an entity.
   * 
   * @param entityId The entity ID to remove the component from
   * @param componentClass The component class to remove
   * @param dirtyFlags Dirty flags to set after removal
   */
  static removeComponent<T extends BaseComponent>(
    entityId: EntityId,
    componentClass: ComponentClassRef<T>,
    dirtyFlags: DirtyFlag
  ): RemoveComponentOperation {
    return {
      id: this.generateId(),
      type: OperationType.REMOVE_COMPONENT,
      entityIds: [entityId],
      entityId,
      componentClass,
      dirtyFlags,
      status: OperationStatus.PENDING,
      priority: 0,
      timestamp: Date.now(),
      async execute(): Promise<OperationResult> {
        // Implementation provided by OperationExecutor
        return {
          status: OperationStatus.PENDING,
          entityIds: this.entityIds,
          dirtyFlags: this.dirtyFlags,
        };
      },
    };
  }

  /**
   * Create an operation to move an entity to a new parent
   */
  static moveEntity(
    entityId: EntityId,
    newParentId: EntityId,
    dirtyFlags: DirtyFlag
  ): MoveEntityOperation {
    return {
      id: this.generateId(),
      type: OperationType.MOVE_ENTITY,
      entityIds: [entityId, newParentId],
      entityId,
      newParentId,
      dirtyFlags,
      status: OperationStatus.PENDING,
      priority: 0,
      timestamp: Date.now(),
      async execute(): Promise<OperationResult> {
        // Implementation provided by OperationExecutor
        return {
          status: OperationStatus.PENDING,
          entityIds: this.entityIds,
          dirtyFlags: this.dirtyFlags,
        };
      },
    };
  }

  /**
   * Create an operation to create a new entity from a prefab token.
   */
  static createEntity(
    entityId: EntityId | undefined,
    prefabType: EntityType,
    configure?: (builder: EntityInstanceBuilder) => EntityInstanceBuilder,
    parentId?: EntityId,
    dirtyFlags?: DirtyFlag
  ): CreateEntityOperation;
  /**
   * Create an operation from pre-built components (legacy — prefer prefab overload).
   */
  static createEntity(
    entityId: EntityId | undefined,
    components: BaseComponent[],
    parentId?: EntityId,
    dirtyFlags?: DirtyFlag
  ): CreateEntityOperation;
  static createEntity(
    entityId: EntityId | undefined,
    prefabOrComponents: EntityType | BaseComponent[],
    configureOrParentId?: ((builder: EntityInstanceBuilder) => EntityInstanceBuilder) | EntityId,
    parentIdOrDirty?: EntityId | DirtyFlag,
    dirtyFlags: DirtyFlag = DirtyFlag.ALL
  ): CreateEntityOperation {
    if (prefabOrComponents instanceof EntityType) {
      const configure = typeof configureOrParentId === 'function'
        ? configureOrParentId
        : undefined;
      const parentId = typeof configureOrParentId === 'string'
        ? configureOrParentId
        : typeof parentIdOrDirty === 'string'
          ? parentIdOrDirty
          : undefined;
      const flags = typeof parentIdOrDirty === 'number'
        ? parentIdOrDirty
        : dirtyFlags;

      return {
        id: this.generateId(),
        type: OperationType.CREATE_ENTITY,
        entityIds: entityId ? [entityId] : [],
        entityId,
        parentId,
        prefabType: prefabOrComponents,
        configure,
        dirtyFlags: flags,
        status: OperationStatus.PENDING,
        priority: 0,
        timestamp: Date.now(),
        async execute(): Promise<OperationResult> {
          return {
            status: OperationStatus.PENDING,
            entityIds: this.entityIds,
            dirtyFlags: this.dirtyFlags,
          };
        },
      };
    }

    const components = prefabOrComponents;
    const parentId = typeof configureOrParentId === 'string'
      ? configureOrParentId
      : undefined;
    const flags = typeof parentIdOrDirty === 'number'
      ? parentIdOrDirty
      : typeof configureOrParentId === 'number'
        ? configureOrParentId
        : dirtyFlags;

    return {
      id: this.generateId(),
      type: OperationType.CREATE_ENTITY,
      entityIds: entityId ? [entityId] : [],
      entityId,
      parentId,
      components,
      initializer: undefined,
      dirtyFlags: flags,
      status: OperationStatus.PENDING,
      priority: 0,
      timestamp: Date.now(),
      async execute(): Promise<OperationResult> {
        return {
          status: OperationStatus.PENDING,
          entityIds: this.entityIds,
          dirtyFlags: this.dirtyFlags,
        };
      },
    };
  }

  /**
   * Create an operation to delete an entity
   */
  static deleteEntity(
    entityId: EntityId,
    dirtyFlags: DirtyFlag = DirtyFlag.ALL
  ): DeleteEntityOperation {
    return {
      id: this.generateId(),
      type: OperationType.DELETE_ENTITY,
      entityIds: [entityId],
      entityId,
      dirtyFlags,
      status: OperationStatus.PENDING,
      priority: 0,
      timestamp: Date.now(),
      async execute(): Promise<OperationResult> {
        // Implementation provided by OperationExecutor
        return {
          status: OperationStatus.PENDING,
          entityIds: this.entityIds,
          dirtyFlags: this.dirtyFlags,
        };
      },
    };
  }

  /**
   * Create a custom operation
   */
  static custom(
    entityIds: EntityId[],
    executeFn: (world: EntityLifecycleManager) => Promise<OperationResult>,
    dirtyFlags: DirtyFlag
  ): CustomOperation {
    return {
      id: this.generateId(),
      type: OperationType.CUSTOM,
      entityIds,
      executeFn,
      dirtyFlags,
      status: OperationStatus.PENDING,
      priority: 0,
      timestamp: Date.now(),
      async execute(): Promise<OperationResult> {
        // Custom operations use their executeFn directly
        return {
          status: OperationStatus.PENDING,
          entityIds: this.entityIds,
          dirtyFlags: this.dirtyFlags,
        };
      },
    };
  }

  /**
   * Create a network mutator operation.
   * 
   * This is typically called by the server after receiving a NetworkMutatorMessage
   * from a client and looking up the mutator function from SerializationRegistry.
   * 
   * @param entityId Target entity ID
   * @param componentType Component type name (e.g., 'VelocityComponent')
   * @param mutatorName Mutator method name (e.g., 'setVelocity')
   * @param mutatorFn The mutator function (looked up from SerializationRegistry)
   * @param args Arguments to pass to the mutator
   * @param dirtyFlags Dirty flags to set on success
   * @param context Operation context (typically created from client ID)
   * @param clientTick Optional client tick for debugging/future rollback
   */
  static networkMutator(
    entityId: EntityId,
    componentType: string,
    mutatorName: string,
    mutatorFn: MutatorFunction,
    args: MutatorArgs,
    dirtyFlags: DirtyFlag,
    context?: OperationContext,
    clientTick?: number
  ): NetworkMutatorOperation {
    return {
      id: this.generateId(),
      type: OperationType.NETWORK_MUTATOR,
      entityIds: [entityId],
      entityId,
      componentType,
      mutatorName,
      mutatorFn,
      args,
      dirtyFlags,
      status: OperationStatus.PENDING,
      priority: 0,
      timestamp: Date.now(),
      context,
      clientTick,
      async execute(): Promise<OperationResult> {
        // Implementation provided by OperationExecutor
        return {
          status: OperationStatus.PENDING,
          entityIds: this.entityIds,
          dirtyFlags: this.dirtyFlags,
        };
      },
    };
  }

  /**
   * Create a mutator operation that executes a registered mutator by reference.
   * 
   * This is the preferred method for component mutations as it produces fully
   * serializable operations that can cross worker/network boundaries.
   * 
   * @param entityId The entity ID to mutate
   * @param componentClass The component class containing the mutator
   * @param mutatorName The name of the mutator method (e.g., 'setPosition')
   * @param args Serializable arguments to pass to the mutator
   * @param dirtyFlags Optional dirty flags (defaults to component's static dirtyFlag)
   * 
   * @example
   * ```typescript
   * // Using an explicit @Mutator decorated method
   * const op = OperationFactory.mutate(
   *   entity.id,
   *   PositionComponent,
   *   'setPosition',
   *   [100, 200],
   *   DirtyFlag.POSITION
   * );
   * 
   * // Using auto-generated setter (if @NetworkField exists for 'x')
   * const op = OperationFactory.mutate(
   *   entity.id,
   *   PositionComponent,
   *   'setX',
   *   [100]
   * );
   * ```
   */
  static mutate<T extends BaseComponent>(
    entityId: EntityId,
    componentClass: ComponentClassRef<T>,
    mutatorName: string,
    args: MutatorArgs,
    dirtyFlags?: DirtyFlag
  ): MutatorOperation {
    // If dirtyFlags not provided, try to get from component class
    // (requires component to have static dirtyFlag property)
    const resolvedDirtyFlags = dirtyFlags ?? 
      ((componentClass as unknown as { dirtyFlag?: DirtyFlag }).dirtyFlag ?? DirtyFlag.NONE);
    
    return {
      id: this.generateId(),
      type: OperationType.MUTATOR,
      entityIds: [entityId],
      entityId,
      componentType: componentClass.name,
      mutatorName,
      args,
      dirtyFlags: resolvedDirtyFlags,
      status: OperationStatus.PENDING,
      priority: 0,
      timestamp: Date.now(),
      async execute(): Promise<OperationResult> {
        // Implementation provided by OperationExecutor
        return {
          status: OperationStatus.PENDING,
          entityIds: this.entityIds,
          dirtyFlags: this.dirtyFlags,
        };
      },
    };
  }
}

/**
 * Interface for entity lifecycle management.
 * World implements this to provide entity registration/removal/movement.
 */
export interface EntityLifecycleManager {
  /** Get the entities map for lookups (readonly - modifications go through methods) */
  getEntities(): ReadonlyMap<EntityId, Entity>;
  
  /** Register a new entity with an optional parent */
  registerEntity(entity: Entity, parent?: Entity): void;
  
  /** Remove an entity by ID */
  removeEntity(entityId: EntityId): Entity | undefined;
  
  /** Move an entity to a new parent */
  moveEntity(entityId: EntityId, newParentId: EntityId): boolean;
  
  /** Get the root entity */
  getRoot(): Entity;

  /**
   * Default parent for new entities when no parentId is specified.
   * Scoped executors return the scope entity; root returns itself.
   */
  getDefaultParent?(): Entity;
  
  /** Get a projection by class (optional - not all lifecycle managers have projections) */
  getProjection?<T extends Projection>(projectionClass: ProjectionClass<T>): T | undefined;
  
  /** Enqueue an event to be dispatched at the start of the next tick */
  enqueueEvent?(event: BaseEvent): void;
  
  /** Emit a lifecycle event (for component removal tracking etc) */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  emit?<E>(eventClass: new (...args: any[]) => E, ...args: any[]): void;
  
  /** Get the scheduler for coroutines and timed callbacks (optional) */
  getScheduler?(): Scheduler;
  
  /** Get the current world runtime in milliseconds (optional) */
  getRuntime?(): number;
  
  /** Get an entity by ID (optional - entities map provides readonly access) */
  getEntity?(entityId: EntityId): Entity | undefined;
}

/**
 * Executes system operations with Immer for immutable state updates.
 * Requires an EntityLifecycleManager (typically a World) for entity operations.
 */
export class OperationExecutor {
  private _operations: SystemOperation[] = [];
  private _world: EntityLifecycleManager;
  private _context: OperationContext;

  /** Access to the entities map */
  getEntities(): ReadonlyMap<EntityId, Entity> {
    return this._world.getEntities();
  }

  getOperations(): SystemOperation[] {
    return this._operations;
  }

  getContext(): OperationContext {
    return this._context;
  }

  constructor(world: EntityLifecycleManager, context: OperationContext = SERVER_CONTEXT) {
    this._world = world;
    this._context = context;
  }

  /**
   * Set the operation context (who is performing operations)
   */
  setContext(context: OperationContext): void {
    this._context = context;
  }

  /**
   * Get a projection by class from the underlying world.
   * Returns undefined if the world doesn't support projections or the projection isn't registered.
   */
  getProjection<T extends Projection>(projectionClass: ProjectionClass<T>): T | undefined {
    if (this._world.getProjection) {
      return this._world.getProjection(projectionClass);
    }
    return undefined;
  }

  /**
   * Enqueue an event to be dispatched at the start of the next tick.
   * This allows systems to generate events during execution that other systems
   * can react to in the following tick.
   */
  enqueueEvent(event: BaseEvent): void {
    if (this._world.enqueueEvent) {
      this._world.enqueueEvent(event);
    } else {
      console.warn('[OperationExecutor] World does not support event enqueueing');
    }
  }

  getScheduler(): Scheduler | undefined {
    return this._world.getScheduler?.();
  }

  getRuntime(): number {
    return this._world.getRuntime?.() ?? 0;
  }

  getRoot(): Entity {
    return this._world.getRoot();
  }

  getDefaultParent(): Entity {
    return this._world.getDefaultParent?.() ?? this._world.getRoot();
  }

  /**
   * Get an entity by ID from the underlying world.
   * Convenience method that handles both getEntity() and entities map lookup.
   */
  getEntity(entityId: EntityId): Entity | undefined {
    if (this._world.getEntity) {
      return this._world.getEntity(entityId);
    }
    return this._world.getEntities().get(entityId);
  }

  /**
   * Validate write authority for a component operation.
   * @returns true if the operation is allowed, false if denied
   */
  private validateWriteAuthority(
    entity: Entity,
    componentClass: { name: string; ownership?: ComponentOwnership }
  ): boolean {
    // Get ownership (instance override or class default)
    const override = entity.getComponentOwnershipOverride(componentClass.name);
    const ownership = override ?? componentClass.ownership ?? DEFAULT_OWNERSHIP;

    switch (ownership.write) {
      case WriteAuthority.SERVER_ONLY:
        return this._context.isServer;

      case WriteAuthority.CLIENT_OWNER: {
        if (this._context.isServer) return true;
        const clientRef = entity.getComponent(ClientRefComponent);
        return clientRef?.clientId === this._context.clientId;
      }

      case WriteAuthority.ANY:
        return true;

      default:
        return false;
    }
  }

  /**
   * Handle a write authority violation
   */
  private handleWriteViolation(
    operation: SystemOperation,
    entity: Entity,
    componentType: string
  ): OperationResult {
    const message = `Write authority violation: ${this._context.isServer ? 'server' : `client ${this._context.clientId}`} cannot modify ${componentType} on entity ${entity.id}`;
    
    if (this._context.environment === 'development') {
      // In development, throw an error for visibility
      throw new Error(message);
    }
    
    // In production, silently reject
    return {
      status: OperationStatus.FAILED,
      entityIds: operation.entityIds,
      dirtyFlags: DirtyFlag.NONE,
      error: new Error(message),
    };
  }

  /**
   * Queue an operation for execution
   */
  queueOperation(operation: SystemOperation): void {
    this._operations.push(operation);
  }

  /**
   * Execute all queued operations
   * @returns Map of entity IDs to dirty flags that were set (only for successful operations)
   */
  async executeOperations(): Promise<Map<EntityId, DirtyFlag>> {
    // Sort operations by priority
    this._operations.sort((a, b) => a.priority - b.priority);

    const results: OperationResult[] = [];
    const dirtyEntities = new Map<EntityId, DirtyFlag>();

    // Execute operations sequentially
    for (const operation of this._operations) {
      operation.status = OperationStatus.RUNNING;

      try {
        const result = await this.executeOperation(operation);
        results.push(result);

        // Only track dirty entities for successful operations
        // Failed operations are no-ops and should not signal updates
        if (result.status === OperationStatus.COMPLETED) {
          for (const entityId of result.entityIds) {
            const currentFlags = dirtyEntities.get(entityId) || DirtyFlag.NONE;
            dirtyEntities.set(entityId, currentFlags | result.dirtyFlags);
          }
        }
      } catch (error) {
        // In development mode, re-throw errors for visibility
        if (this._context.environment === 'development') {
          throw error;
        }
        
        results.push({
          status: OperationStatus.FAILED,
          entityIds: operation.entityIds,
          dirtyFlags: operation.dirtyFlags,
          error: error instanceof Error ? error : new Error(String(error)),
        });
      }
    }

    // Clear the operation queue
    this._operations = [];

    return dirtyEntities;
  }

  /**
   * Execute a single operation with Immer for immutability
   */
  private async executeOperation(
    operation: SystemOperation
  ): Promise<OperationResult> {
    switch (operation.type) {
      case OperationType.UPDATE_COMPONENT:
        return this.executeUpdateComponent(operation);

      case OperationType.ADD_COMPONENT:
        return this.executeAddComponent(operation);

      case OperationType.REMOVE_COMPONENT:
        return this.executeRemoveComponent(operation);

      case OperationType.MOVE_ENTITY:
        return this.executeMoveEntity(operation);

      case OperationType.CREATE_ENTITY:
        return this.executeCreateEntity(operation);

      case OperationType.DELETE_ENTITY:
        return this.executeDeleteEntity(operation);

      case OperationType.CUSTOM:
        return operation.executeFn(this._world);

      case OperationType.NETWORK_MUTATOR:
        return this.executeNetworkMutator(operation);

      case OperationType.MUTATOR:
        return this.executeMutator(operation);

      default:
        throw new Error(
          `Unsupported operation type: ${(operation as { type: string }).type}`
        );
    }
  }

  /**
   * Execute a component update operation with Immer
   */
  private async executeUpdateComponent(
    operation: UpdateComponentOperation
  ): Promise<OperationResult> {
    const { entityId, entityIds, componentClass, updateFn } = operation;

    const updateComponent = (entity: Entity): OperationResult | null => {
      // Validate write authority
      const componentClassWithOwnership = componentClass as { name: string; ownership?: ComponentOwnership };
      if (!this.validateWriteAuthority(entity, componentClassWithOwnership)) {
        return this.handleWriteViolation(operation, entity, componentClass.name);
      }

      const component = entity.getComponent(componentClass);
      if (!component) {
        return {
          status: OperationStatus.FAILED,
          entityIds: [entityId],
          dirtyFlags: operation.dirtyFlags,
          error: new Error(
            `Component not found: ${componentClass.name} on entity ${entityId}`
          ),
        };
      }

      // Check for Immer's immerable symbol (not string property)
      if (immerable in component) {
        const updatedComponent = safeImmerProduce(
          component,
          (draft) => updateFn(draft),
          `${componentClass.name} on entity ${entityId}`
        );
        entity.replaceComponent(updatedComponent);
      } else {
        // Clone the component preserving the prototype chain
        // Using Object.create + Object.assign to maintain class identity
        const clonedComponent = Object.assign(
          Object.create(Object.getPrototypeOf(component)),
          component
        );
        updateFn(clonedComponent);
        entity.replaceComponent(clonedComponent);
      }
      
      return null; // Success, no error
    };

    if (entityIds.length > 1) {
      for (const entityId of entityIds) {
        const entity = this.getEntities().get(entityId);
        if (entity) {
          const result = updateComponent(entity);
          if (result) return result; // Return early on error
        }
      }
    } else {
      const entity = this.getEntities().get(entityId);
      if (!entity) {
        return {
          status: OperationStatus.FAILED,
          entityIds: [entityId],
          dirtyFlags: operation.dirtyFlags,
          error: new Error(`Entity not found: ${entityId}`),
        };
      }

      const result = updateComponent(entity);
      if (result) return result; // Return early on error
    }

    return {
      status: OperationStatus.COMPLETED,
      entityIds,
      dirtyFlags: operation.dirtyFlags,
    };
  }

  /**
   * Execute an add component operation
   */
  private async executeAddComponent(
    operation: AddComponentOperation
  ): Promise<OperationResult> {
    const { entityId, component } = operation;
    const entity = this.getEntities().get(entityId);

    if (!entity) {
      return {
        status: OperationStatus.FAILED,
        entityIds: [entityId],
        dirtyFlags: operation.dirtyFlags,
        error: new Error(`Entity not found: ${entityId}`),
      };
    }

    // Validate write authority for the component being added
    const componentClass = component.constructor as { name: string; ownership?: ComponentOwnership };
    if (!this.validateWriteAuthority(entity, componentClass)) {
      return this.handleWriteViolation(operation, entity, componentClass.name);
    }

    entity.addComponent(component);

    return {
      status: OperationStatus.COMPLETED,
      entityIds: [entityId],
      dirtyFlags: operation.dirtyFlags,
    };
  }

  /**
   * Execute a remove component operation
   */
  private async executeRemoveComponent(
    operation: RemoveComponentOperation
  ): Promise<OperationResult> {
    const { entityId, componentClass } = operation;
    const entity = this.getEntities().get(entityId);

    if (!entity) {
      return {
        status: OperationStatus.FAILED,
        entityIds: [entityId],
        dirtyFlags: operation.dirtyFlags,
        error: new Error(`Entity not found: ${entityId}`),
      };
    }

    if (!entity.hasComponent(componentClass)) {
      return {
        status: OperationStatus.FAILED,
        entityIds: [entityId],
        dirtyFlags: operation.dirtyFlags,
        error: new Error(
          `Component not found: ${componentClass.name} on entity ${entityId}`
        ),
      };
    }

    // Validate write authority
    const componentClassWithOwnership = componentClass as { name: string; ownership?: ComponentOwnership };
    if (!this.validateWriteAuthority(entity, componentClassWithOwnership)) {
      return this.handleWriteViolation(operation, entity, componentClass.name);
    }

    entity.removeComponent(componentClass);

    // Emit event so NetworkHost can track component removal for replication
    // Pass constructor args directly, not a pre-built event
    this._world.emit?.(ComponentRemovedEvent, entityId, componentClass.name);

    return {
      status: OperationStatus.COMPLETED,
      entityIds: [entityId],
      dirtyFlags: operation.dirtyFlags,
    };
  }

  /**
   * Execute a move entity operation
   */
  private async executeMoveEntity(
    operation: MoveEntityOperation
  ): Promise<OperationResult> {
    const { entityId, newParentId } = operation;
    const entity = this._world.getEntities().get(entityId);

    if (!entity) {
      return {
        status: OperationStatus.FAILED,
        entityIds: [entityId, newParentId],
        dirtyFlags: operation.dirtyFlags,
        error: new Error(`Entity not found: ${entityId}`),
      };
    }

    if (!this._world.getEntities().has(newParentId)) {
      return {
        status: OperationStatus.FAILED,
        entityIds: [entityId, newParentId],
        dirtyFlags: operation.dirtyFlags,
        error: new Error(`New parent entity not found: ${newParentId}`),
      };
    }

    // Get the current parent ID before move
    const currentParentId = entity.parent?.id;

    // Move via World (emits EntityMovedEvent)
    this._world.moveEntity(entityId, newParentId);

    return {
      status: OperationStatus.COMPLETED,
      entityIds: [
        entityId,
        newParentId,
        ...(currentParentId ? [currentParentId] : []),
      ],
      dirtyFlags: operation.dirtyFlags,
    };
  }

  /**
   * Execute a create entity operation
   */
  private async executeCreateEntity(
    operation: CreateEntityOperation
  ): Promise<OperationResult> {
    const { entityId, parentId, components, prefabType, configure, initializer, dirtyFlags } = operation;

    const newEntity = entityId ? new Entity(entityId) : new Entity();

    let resolvedComponents = components;
    if (prefabType) {
      let builder = new EntityInstanceBuilder(prefabType);
      if (entityId) {
        builder.withId(entityId);
      }
      if (configure) {
        builder = configure(builder);
      }
      resolvedComponents = builder.buildComponents();
      newEntity.setPrefabType(prefabType);
    }

    if (resolvedComponents) {
      for (const component of resolvedComponents) {
        newEntity.addComponent(component);
      }
    }
    
    // Apply initializer if provided (runs on the new entity directly)
    if (initializer) {
      // Cast to any to satisfy Immer's Draft type - safe because entity is new
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      initializer(newEntity as any);
    }
    
    // Determine parent (specified, scope default, or root)
    const parent = parentId
      ? this._world.getEntities().get(parentId)
      : (this._world.getDefaultParent?.() ?? this._world.getRoot());
    
    // Register the entity with the World (emits EntityCreatedEvent)
    this._world.registerEntity(newEntity, parent);
    
    // Mark as dirty
    newEntity.markDirty(dirtyFlags);
    
    return {
      status: OperationStatus.COMPLETED,
      entityIds: [newEntity.id],
      dirtyFlags: dirtyFlags,
    };
  }

  /**
   * Execute a delete entity operation
   */
  private async executeDeleteEntity(
    operation: DeleteEntityOperation
  ): Promise<OperationResult> {
    const { entityId } = operation;
    const entity = this._world.getEntities().get(entityId);

    if (!entity) {
      return {
        status: OperationStatus.FAILED,
        entityIds: [entityId],
        dirtyFlags: operation.dirtyFlags,
        error: new Error(`Entity not found: ${entityId}`),
      };
    }

    // Get the parent before removal
    const parentId = entity.parent?.id;

    // Remove the entity via World (emits EntityRemovedEvent)
    this._world.removeEntity(entityId);

    return {
      status: OperationStatus.COMPLETED,
      entityIds: parentId ? [parentId] : [],
      dirtyFlags: operation.dirtyFlags,
    };
  }

  /**
   * Execute a network mutator operation.
   * 
   * This applies a registered mutator function to a component using Immer
   * for immutable state updates. The mutator function validates and mutates
   * the component, returning a MutatorResult indicating success or failure.
   */
  private async executeNetworkMutator(
    operation: NetworkMutatorOperation
  ): Promise<OperationResult> {
    const { entityId, componentType, mutatorName, mutatorFn, args } = operation;
    const entity = this.getEntities().get(entityId);

    if (!entity) {
      return {
        status: OperationStatus.FAILED,
        entityIds: [entityId],
        dirtyFlags: DirtyFlag.NONE,
        error: new Error(`Entity not found: ${entityId}`),
      };
    }

    // Get the component by type name (internal lookup)
    const component = entity._getComponentByType(componentType);
    if (!component) {
      return {
        status: OperationStatus.FAILED,
        entityIds: [entityId],
        dirtyFlags: DirtyFlag.NONE,
        error: new Error(`Component ${componentType} not found on entity ${entityId}`),
      };
    }

    // Validate write authority
    const componentClass = component.constructor as { name: string; ownership?: ComponentOwnership };
    if (!this.validateWriteAuthority(entity, componentClass)) {
      return this.handleWriteViolation(operation, entity, componentType);
    }

    // Apply the mutator using Immer with safe error handling
    let mutatorResult: MutatorResult = { success: false, reason: 'Mutator did not return a result' };
    
    const updatedComponent = safeImmerProduce(
      component,
      (draft) => {
        mutatorResult = mutatorFn(draft, ...args);
      },
      `${componentType}.${mutatorName} mutator on entity ${entityId}`
    );

    // Check if mutator succeeded
    if (!mutatorResult.success) {
      return {
        status: OperationStatus.FAILED,
        entityIds: [entityId],
        dirtyFlags: DirtyFlag.NONE,
        error: new Error(`Mutator ${componentType}.${mutatorName} failed: ${mutatorResult.reason}`),
      };
    }

    // Replace the component with the updated version
    entity.replaceComponent(updatedComponent);

    return {
      status: OperationStatus.COMPLETED,
      entityIds: [entityId],
      dirtyFlags: operation.dirtyFlags,
    };
  }

  /**
   * Execute a mutator operation.
   * 
   * Resolves the mutator function from SerializationRegistry using the
   * composite key (componentType, mutatorName), then applies it using Immer.
   * 
   * This supports:
   * - Explicit mutators registered via @Mutator decorator
   * - Auto-generated setters for @NetworkField properties (set<FieldName> pattern)
   */
  private async executeMutator(
    operation: MutatorOperation
  ): Promise<OperationResult> {
    const { entityId, componentType, mutatorName, args } = operation;
    const entity = this.getEntities().get(entityId);

    if (!entity) {
      return {
        status: OperationStatus.FAILED,
        entityIds: [entityId],
        dirtyFlags: DirtyFlag.NONE,
        error: new Error(`Entity not found: ${entityId}`),
      };
    }

    // Get the component by type name
    const component = entity._getComponentByType(componentType);
    if (!component) {
      return {
        status: OperationStatus.FAILED,
        entityIds: [entityId],
        dirtyFlags: DirtyFlag.NONE,
        error: new Error(`Component ${componentType} not found on entity ${entityId}`),
      };
    }

    // Resolve the mutator function from the registry
    // Import dynamically to avoid circular dependency
    const { SerializationRegistry } = await import('../serialization/registry');
    const mutatorFn = SerializationRegistry.getMutator(componentType, mutatorName);
    
    if (!mutatorFn) {
      return {
        status: OperationStatus.FAILED,
        entityIds: [entityId],
        dirtyFlags: DirtyFlag.NONE,
        error: new Error(`Mutator ${componentType}.${mutatorName} not found`),
      };
    }

    // Validate write authority
    const componentClass = component.constructor as { name: string; ownership?: ComponentOwnership };
    if (!this.validateWriteAuthority(entity, componentClass)) {
      return this.handleWriteViolation(operation, entity, componentType);
    }

    // Apply the mutator using Immer with safe error handling
    let mutatorResult: MutatorResult = { success: false, reason: 'Mutator did not return a result' };
    
    const updatedComponent = safeImmerProduce(
      component,
      (draft: BaseComponent) => {
        mutatorResult = mutatorFn(draft, ...args);
      },
      `${componentType}.${mutatorName} mutator on entity ${entityId}`
    );

    // Check if mutator succeeded
    if (!mutatorResult.success) {
      return {
        status: OperationStatus.FAILED,
        entityIds: [entityId],
        dirtyFlags: DirtyFlag.NONE,
        error: new Error(`Mutator ${componentType}.${mutatorName} failed: ${mutatorResult.reason}`),
      };
    }

    // Replace the component with the updated version
    entity.replaceComponent(updatedComponent);

    return {
      status: OperationStatus.COMPLETED,
      entityIds: [entityId],
      dirtyFlags: operation.dirtyFlags,
    };
  }
}
