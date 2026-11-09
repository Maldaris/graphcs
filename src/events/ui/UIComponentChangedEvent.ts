import { BaseEvent, GameEvent } from '../../utils/EventTypes';
import { EntityId } from '../../utils/EntityId';
import { BaseComponent } from '../../core/Component';

/**
 * Type for a component class reference.
 */
export type ComponentClass<T extends BaseComponent = BaseComponent> = new (...args: unknown[]) => T;

/**
 * Event emitted when a UI-relevant component changes on an entity.
 * 
 * This event is emitted by UIStateSystem when it detects that an entity
 * has the DirtyFlag.UI set. React hooks can subscribe to this event
 * to trigger re-renders when component state changes.
 * 
 * The nonce is a random value used to bust React memo caches - it changes
 * each time the event is emitted, ensuring React detects the change.
 * 
 * @example
 * ```typescript
 * // In a React hook
 * eventSubscriber.on(UIComponentChangedEvent, (event) => {
 *   if (event.entityId === myEntityId && event.componentClass === InventoryComponent) {
 *     setNonce(event.nonce);  // Trigger re-render
 *   }
 * });
 * ```
 */
@GameEvent()
export class UIComponentChangedEvent extends BaseEvent {
  constructor(
    /** The entity whose component changed */
    public readonly entityId: EntityId,
    /** The class of the component that changed */
    public readonly componentClass: ComponentClass,
    /** Random nonce value for cache busting */
    public readonly nonce: number,
  ) {
    super(entityId, false); // Don't bubble
  }
}

