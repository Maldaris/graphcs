/**
 * PositionComponent
 *
 * Core 2D/3D position component for entities.
 * Server authoritative by default.
 * Includes facing direction for sprite rendering.
 */

import { BaseComponent } from '../core/Component';
import { DirtyFlag } from '../core/DirtyFlag';
import { OwnershipPresets } from '../core/Ownership';
import { Networked, NetworkField, Mutator } from '../serialization/registry';
import { AutoserdesBuilder, DeserializedData, MutatorResult } from '../serialization';
import { SpriteDirection } from '../render/types';

/**
 * Position component for 2D/3D coordinates.
 * Server authoritative - clients cannot modify directly.
 * Includes facing direction updated by movement systems.
 */
@Networked({ ownership: OwnershipPresets.SERVER_AUTHORITATIVE })
export class PositionComponent extends BaseComponent {
  // Position and appearance are both dirty when the position changes
  static readonly dirtyFlag = DirtyFlag.POSITION | DirtyFlag.APPEARANCE; 

  @NetworkField()
  public x: number;

  @NetworkField()
  public y: number;

  @NetworkField()
  public z: number;

  /**
   * Entity's facing direction for sprite rendering.
   * Updated by movement systems when velocity is non-zero.
   */
  @NetworkField()
  public facing: SpriteDirection;

  constructor(x: number, y: number, z: number = 0, facing: SpriteDirection = SpriteDirection.SOUTH) {
    super();
    this.x = x;
    this.y = y;
    this.z = z;
    this.facing = facing;
  }

  /**
   * Set position atomically (x and y together).
   * Server-authoritative: only server context can call this.
   */
  @Mutator()
  static setPosition(draft: PositionComponent, x: number, y: number): MutatorResult {
    draft.x = x;
    draft.y = y;
    return { success: true };
  }

  static Builder = class implements AutoserdesBuilder<PositionComponent> {
    _x = 0;
    _y = 0;
    _z = 0;
    _facing: SpriteDirection = SpriteDirection.SOUTH;

    static create() {
      return new this();
    }

    static fromData(data: DeserializedData) {
      return this.create()
        .withX(data.x as number)
        .withY(data.y as number)
        .withZ((data.z as number) ?? 0)
        .withFacing((data.facing as SpriteDirection) ?? SpriteDirection.SOUTH);
    }

    withX(x: number) {
      this._x = x;
      return this;
    }

    withY(y: number) {
      this._y = y;
      return this;
    }

    withZ(z: number) {
      this._z = z;
      return this;
    }

    withFacing(facing: SpriteDirection) {
      this._facing = facing;
      return this;
    }

    build() {
      return new PositionComponent(this._x, this._y, this._z, this._facing);
    }
  };
}
