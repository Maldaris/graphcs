/**
 * Component for UI-renderable entities.
 */

import { Entity } from '../../core/Entity';
import { BaseComponent } from '../../core/Component';
import { DirtyFlag } from '../../core/DirtyFlag';

/**
 * Anchor type for UI positioning.
 */
export type UIAnchor =
  | { type: 'world'; followEntity: boolean }
  | { type: 'screen'; position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center' }
  | { type: 'floating'; initialPosition: { x: string; y: string } }; // css value for position, all css units are allowed

/**
 * Interface for components that provide UI props.
 * Implement this on components that need to render React UI.
 */
export interface IUIRenderable<TProps = unknown> {
  /** Registry key for the React component */
  readonly uiComponentId: string;

  /** Generate props for the React component */
  uiRender(entity: Entity): TProps;
}

/**
 * Component that marks an entity as having a UI representation.
 *
 * The UI renderer will look for this component and use the registered
 * React component to render UI for the entity.
 *
 * @example
 * ```typescript
 * const uiComponent = UIRenderableComponent.Builder.create()
 *   .withUIComponentId('PlayerNameplate')
 *   .withWorldAnchor(true)
 *   .withOffset({ x: 0, y: -20 })
 *   .withZIndex(100)
 *   .build();
 * ```
 */
export class UIRenderableComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.APPEARANCE;

  constructor(
    /** Registry key for the React component */
    public readonly uiComponentId: string,
    /** How the UI is anchored */
    public readonly anchor: UIAnchor,
    /** Offset from anchor position */
    public readonly offset: { x: number; y: number },
    /** Z-index for UI stacking */
    public readonly zIndex: number,
  ) {
    super();
  }

  static Builder = class {
    _uiComponentId: string = '';
    _anchor: UIAnchor = { type: 'world', followEntity: true };
    _offset: { x: number; y: number } = { x: 0, y: 0 };
    _zIndex: number = 0;

    static create(): InstanceType<typeof UIRenderableComponent.Builder> {
      return new this();
    }

    static fromData(data: {
      uiComponentId: string;
      anchor: UIAnchor;
      offset?: { x: number; y: number };
      zIndex?: number;
    }): InstanceType<typeof UIRenderableComponent.Builder> {
      return this.create()
        .withUIComponentId(data.uiComponentId)
        .withAnchor(data.anchor)
        .withOffset(data.offset ?? { x: 0, y: 0 })
        .withZIndex(data.zIndex ?? 0);
    }

    withUIComponentId(id: string): this {
      this._uiComponentId = id;
      return this;
    }

    withAnchor(anchor: UIAnchor): this {
      this._anchor = anchor;
      return this;
    }

    withWorldAnchor(followEntity: boolean = true): this {
      this._anchor = { type: 'world', followEntity };
      return this;
    }

    withScreenAnchor(position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center'): this {
      this._anchor = { type: 'screen', position };
      return this;
    }

    withOffset(offset: { x: number; y: number }): this {
      this._offset = offset;
      return this;
    }

    withZIndex(zIndex: number): this {
      this._zIndex = zIndex;
      return this;
    }

    build(): UIRenderableComponent {
      return new UIRenderableComponent(this._uiComponentId, this._anchor, this._offset, this._zIndex);
    }
  };
}

