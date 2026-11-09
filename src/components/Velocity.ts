/**
 * VelocityComponent
 *
 * Core velocity component for 3D movement.
 * Provides getDirection() for sprite facing based on XY velocity.
 */

import { Vector3Component, Vector3Builder } from './Vector3';
import { DirtyFlag } from '../core/DirtyFlag';
import { SpriteDirection } from '../render/types';
import { DeserializedData } from '../serialization';

/**
 * Velocity component for 3D movement.
 * Provides getDirection() for sprite facing based on XY velocity.
 */
export class VelocityComponent extends Vector3Component {
  static readonly dirtyFlag = DirtyFlag.POSITION;

  constructor(x: number, y: number, z: number = 0) {
    super(x, y, z);
    // Re-assign after super() to satisfy TypeScript's definite assignment
    this.x = x;
    this.y = y;
    this.z = z;
  }

  /**
   * Compute facing direction from XY velocity.
   * Returns null if stationary (no direction change).
   */
  getDirection(): SpriteDirection | null {
    if (this.x === 0 && this.y === 0) {
      return null;
    }
    if (Math.abs(this.x) >= Math.abs(this.y)) {
      return this.x > 0 ? SpriteDirection.EAST : SpriteDirection.WEST;
    }
    return this.y > 0 ? SpriteDirection.SOUTH : SpriteDirection.NORTH;
  }

  static Builder = class extends Vector3Builder<VelocityComponent> {
    static create() {
      return new this();
    }

    static fromData(data: DeserializedData) {
      return this.create()
        .withX(data.x as number)
        .withY(data.y as number)
        .withZ((data.z as number) ?? 0);
    }

    build() {
      return new VelocityComponent(this._x, this._y, this._z);
    }
  };
}

