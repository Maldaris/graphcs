import 'reflect-metadata';
import { BaseComponent, DirtyFlag } from '../../../src';
import { 
    Networked, 
    NetworkField, 
    AutoserdesBuilder, 
    DeserializedData 
} from '../../../src';
import { EntityType, spatialConfig } from '../../../src/core/EntityType';
import { EntityTypeRegistry } from '../../../src/core/EntityTypeRegistry';

/**
 * Test position component with @Networked decorator for persistence tests.
 */
@Networked()
export class TestPositionComponent extends BaseComponent {
    static readonly dirtyFlag = DirtyFlag.POSITION;

    @NetworkField()
    public x: number;

    @NetworkField()
    public y: number;

    constructor(x: number, y: number) {
        super();
        this.x = x;
        this.y = y;
    }

    static Builder = class implements AutoserdesBuilder<TestPositionComponent> {
        _x = 0;
        _y = 0;

        static create() { return new this(); }

        static fromData(data: DeserializedData) {
            return this.create()
                .withX(data.x as number)
                .withY(data.y as number);
        }

        withX(x: number) { this._x = x; return this; }
        withY(y: number) { this._y = y; return this; }

        build() { return new TestPositionComponent(this._x, this._y); }
    };
}

/**
 * Test appearance component with @Networked decorator.
 */
@Networked()
export class TestAppearanceComponent extends BaseComponent {
    static readonly dirtyFlag = DirtyFlag.APPEARANCE;

    @NetworkField()
    public shape: string;

    @NetworkField()
    public color: string;

    constructor(shape: string, color: string) {
        super();
        this.shape = shape;
        this.color = color;
    }

    static Builder = class implements AutoserdesBuilder<TestAppearanceComponent> {
        _shape = 'rectangle';
        _color = '#FFFFFF';

        static create() { return new this(); }

        static fromData(data: DeserializedData) {
            return this.create()
                .withShape(data.shape as string)
                .withColor(data.color as string);
        }

        withShape(shape: string) { this._shape = shape; return this; }
        withColor(color: string) { this._color = color; return this; }

        build() { return new TestAppearanceComponent(this._shape, this._color); }
    };
}

/**
 * Test health component with @Networked decorator.
 */
@Networked()
export class TestHealthComponent extends BaseComponent {
    static readonly dirtyFlag = DirtyFlag.METADATA;

    @NetworkField()
    public current: number;

    @NetworkField()
    public max: number;

    constructor(current: number, max: number) {
        super();
        this.current = current;
        this.max = max;
    }

    static Builder = class implements AutoserdesBuilder<TestHealthComponent> {
        _current = 100;
        _max = 100;

        static create() { return new this(); }

        static fromData(data: DeserializedData) {
            return this.create()
                .withCurrent(data.current as number)
                .withMax(data.max as number);
        }

        withCurrent(current: number) { this._current = current; return this; }
        withMax(max: number) { this._max = max; return this; }

        build() { return new TestHealthComponent(this._current, this._max); }
    };
}

/** Prefab tokens for persistence tests — registered on first use. */
export let TestBox: EntityType;
export let TestPlayer: EntityType;
export let TestItem: EntityType;

/**
 * Helper to register test EntityTypes for persistence tests.
 * Call clearTestEntityTypes() in afterEach to clean up.
 */
export function registerTestEntityTypes(): void {
    if (!TestBox || !EntityTypeRegistry.has(TestBox)) {
        TestBox = EntityType.Builder.create()
            .withTypeName('TestBox')
            .withLoadOrder(10)
            .withComponent(TestPositionComponent, b => b.withX(0).withY(0), false)
            .withComponent(TestAppearanceComponent, b => b.withShape('box').withColor('#FF0000'), true)
            .withSpatialConfig(spatialConfig(TestPositionComponent, 'x', 'y'))
            .register();
    }

    if (!TestPlayer || !EntityTypeRegistry.has(TestPlayer)) {
        TestPlayer = EntityType.Builder.create()
            .withTypeName('TestPlayer')
            .withLoadOrder(20)
            .withComponent(TestPositionComponent, b => b.withX(0).withY(0), false)
            .withComponent(TestAppearanceComponent, b => b.withShape('circle').withColor('#00FF00'), true)
            .withComponent(TestHealthComponent, b => b.withCurrent(100).withMax(100), true)
            .withSpatialConfig(spatialConfig(TestPositionComponent, 'x', 'y'))
            .register();
    }

    if (!TestItem || !EntityTypeRegistry.has(TestItem)) {
        TestItem = EntityType.Builder.create()
            .withTypeName('TestItem')
            .withLoadOrder(30)
            .withComponent(TestPositionComponent, b => b.withX(0).withY(0), false)
            .withComponent(TestAppearanceComponent, b => b.withShape('square').withColor('#0000FF'), true)
            .withSpatialConfig(spatialConfig(TestPositionComponent, 'x', 'y'))
            .register();
    }
}

/**
 * Clear test EntityTypes from the registry.
 */
export function clearTestEntityTypes(): void {
    EntityTypeRegistry.clear();
    TestBox = undefined!;
    TestPlayer = undefined!;
    TestItem = undefined!;
}
