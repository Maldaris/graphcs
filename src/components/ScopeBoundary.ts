/**
 * ScopeBoundaryComponent
 *
 * Marks an entity as a scope boundary for simulation and rendering.
 * Replicated to clients so plain Entity instances can participate in
 * scope hierarchy discovery without ScopeEntity typeHierarchy.
 */

import { BaseComponent } from '../core/Component';
import { DirtyFlag } from '../core/DirtyFlag';
import { Networked, NetworkField } from '../serialization/registry';
import { AutoserdesBuilder, DeserializedData } from '../serialization';
import {
  AffineTransform,
  AffineTransformUtils,
  IDENTITY_TRANSFORM,
} from '../core/AffineTransform';

@Networked()
export class ScopeBoundaryComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.SCOPE;

  @NetworkField()
  public x: number;

  @NetworkField()
  public y: number;

  @NetworkField()
  public rotation: number;

  @NetworkField()
  public scaleX: number;

  @NetworkField()
  public scaleY: number;

  constructor(
    x = IDENTITY_TRANSFORM.x,
    y = IDENTITY_TRANSFORM.y,
    rotation = IDENTITY_TRANSFORM.rotation,
    scaleX = IDENTITY_TRANSFORM.scaleX,
    scaleY = IDENTITY_TRANSFORM.scaleY,
  ) {
    super();
    this.x = x;
    this.y = y;
    this.rotation = rotation;
    this.scaleX = scaleX;
    this.scaleY = scaleY;
  }

  get localTransform(): AffineTransform {
    return AffineTransformUtils.create(
      this.x,
      this.y,
      this.rotation,
      this.scaleX,
      this.scaleY,
    );
  }

  static Builder = class implements AutoserdesBuilder<ScopeBoundaryComponent> {
    _x = IDENTITY_TRANSFORM.x;
    _y = IDENTITY_TRANSFORM.y;
    _rotation = IDENTITY_TRANSFORM.rotation;
    _scaleX = IDENTITY_TRANSFORM.scaleX;
    _scaleY = IDENTITY_TRANSFORM.scaleY;

    static create() {
      return new this();
    }

    static fromData(data: DeserializedData) {
      const transform = data.localTransform as AffineTransform | undefined;
      if (transform) {
        return this.create().withLocalTransform(transform);
      }
      return this.create()
        .withX((data.x as number) ?? IDENTITY_TRANSFORM.x)
        .withY((data.y as number) ?? IDENTITY_TRANSFORM.y)
        .withRotation((data.rotation as number) ?? IDENTITY_TRANSFORM.rotation)
        .withScaleX((data.scaleX as number) ?? IDENTITY_TRANSFORM.scaleX)
        .withScaleY((data.scaleY as number) ?? IDENTITY_TRANSFORM.scaleY);
    }

    withLocalTransform(transform: AffineTransform) {
      this._x = transform.x;
      this._y = transform.y;
      this._rotation = transform.rotation;
      this._scaleX = transform.scaleX;
      this._scaleY = transform.scaleY;
      return this;
    }

    withX(x: number) {
      this._x = x;
      return this;
    }

    withY(y: number) {
      this._y = y;
      return this;
    }

    withRotation(rotation: number) {
      this._rotation = rotation;
      return this;
    }

    withScaleX(scaleX: number) {
      this._scaleX = scaleX;
      return this;
    }

    withScaleY(scaleY: number) {
      this._scaleY = scaleY;
      return this;
    }

    build() {
      return new ScopeBoundaryComponent(
        this._x,
        this._y,
        this._rotation,
        this._scaleX,
        this._scaleY,
      );
    }
  };
}

/** Read scope-local transform from a scope boundary entity. */
export function getScopeLocalTransform(entity: {
  getComponent<T>(componentClass: new (...args: never[]) => T): T | undefined;
}): AffineTransform | null {
  const comp = entity.getComponent(ScopeBoundaryComponent);
  return comp?.localTransform ?? null;
}
