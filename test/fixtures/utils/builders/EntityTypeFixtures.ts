import { BaseComponent } from '../../../../src/core/Component';
import { DirtyFlag } from '../../../../src/core/DirtyFlag';

/**
 * Test position component with proper Builder pattern for EntityType tests.
 */
export class TestPositionComponentWithBuilder extends BaseComponent {
    static readonly dirtyFlag = DirtyFlag.POSITION;
    
    constructor(
        public readonly x: number,
        public readonly y: number
    ) {
        super();
    }

    static Builder = class {
        _x = 0;
        _y = 0;

        static create() { return new this(); }

        withX(x: number) { this._x = x; return this; }
        withY(y: number) { this._y = y; return this; }

        build() {
            return new TestPositionComponentWithBuilder(this._x, this._y);
        }
    };
}

/**
 * Test appearance component with proper Builder pattern for EntityType tests.
 */
export class TestAppearanceComponentWithBuilder extends BaseComponent {
    static readonly dirtyFlag = DirtyFlag.APPEARANCE;
    
    constructor(
        public readonly shape: string,
        public readonly color: string,
        public readonly size: number
    ) {
        super();
    }

    static Builder = class {
        _shape = 'rectangle';
        _color = '#FFFFFF';
        _size = 32;

        static create() { return new this(); }

        withShape(shape: string) { this._shape = shape; return this; }
        withColor(color: string) { this._color = color; return this; }
        withSize(size: number) { this._size = size; return this; }

        build() {
            return new TestAppearanceComponentWithBuilder(
                this._shape,
                this._color,
                this._size
            );
        }
    };
}

/**
 * Test velocity component with proper Builder pattern for EntityType tests.
 */
export class TestVelocityComponentWithBuilder extends BaseComponent {
    static readonly dirtyFlag = DirtyFlag.PHYSICS;
    
    constructor(
        public readonly vx: number,
        public readonly vy: number
    ) {
        super();
    }

    static Builder = class {
        _vx = 0;
        _vy = 0;

        static create() { return new this(); }

        withVx(vx: number) { this._vx = vx; return this; }
        withVy(vy: number) { this._vy = vy; return this; }

        build() {
            return new TestVelocityComponentWithBuilder(this._vx, this._vy);
        }
    };
}

/**
 * Test health component with proper Builder pattern for EntityType tests.
 */
export class TestHealthComponentWithBuilder extends BaseComponent {
    static readonly dirtyFlag = DirtyFlag.METADATA;
    
    constructor(
        public readonly current: number,
        public readonly max: number
    ) {
        super();
    }

    static Builder = class {
        _current = 100;
        _max = 100;

        static create() { return new this(); }

        withCurrent(current: number) { this._current = current; return this; }
        withMax(max: number) { this._max = max; return this; }

        build() {
            return new TestHealthComponentWithBuilder(this._current, this._max);
        }
    };
}

