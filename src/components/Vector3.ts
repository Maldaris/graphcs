/**
 * Vector3Component
 *
 * Base 3D vector component for position, velocity, or other vector data.
 */

import { BaseComponent } from '../core/Component';
import { AutoserdesBuilder } from '../serialization';

/**
 * Base 3D vector component.
 * Provides x, y, z coordinates for position, velocity, or other vector data.
 */
export abstract class Vector3Component extends BaseComponent {
  public x: number;
  public y: number;
  public z: number;

  constructor(x: number, y: number, z: number = 0) {
    super();
    this.x = x;
    this.y = y;
    this.z = z;
  }

  /** Magnitude of the vector */
  magnitude(): number {
    return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z);
  }

  /** Magnitude in XY plane only */
  magnitude2D(): number {
    return Math.sqrt(this.x * this.x + this.y * this.y);
  }
}

/**
 * Base builder for Vector3Component subclasses.
 */
export abstract class Vector3Builder<T extends Vector3Component>
  implements AutoserdesBuilder<T>
{
  _x = 0;
  _y = 0;
  _z = 0;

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

  abstract build(): T;
}

