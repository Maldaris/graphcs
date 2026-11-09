import 'reflect-metadata';
import { describe, it, beforeEach, before, after } from 'mocha';
import { expect } from 'chai';
import { BaseComponent, DirtyFlag, OwnershipPresets } from '../../src';
import {
    Networked,
    NetworkField,
    NetworkMutator,
    NetworkedOptions,
    BuiltInSerializers,
    SerializationRegistry,
    autoSerializeComponent,
    autoDeserializeComponent,
    canAutoSerialize,
    isNetworked,
    getNetworkFields,
    AutoserdesBuilder,
    DeserializedData,
    MutatorResult,
} from '../../src';

// NOTE: We do NOT clear the registry globally because @Networked() decorators
// run at module load time. Clearing would break all tests that rely on those registrations.

// Test component: simple position
@Networked()
class PositionComponent extends BaseComponent {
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

    static Builder = class implements AutoserdesBuilder<PositionComponent> {
        private _x = 0;
        private _y = 0;

        static create() { return new this(); }

        static fromData(data: DeserializedData) {
            return this.create()
                .withX(data.x as number)
                .withY(data.y as number);
        }

        withX(x: number) { this._x = x; return this; }
        withY(y: number) { this._y = y; return this; }

        build() { return new PositionComponent(this._x, this._y); }
    };
}

// Test component: with Map serializer
@Networked()
class InventoryComponent extends BaseComponent {
    static readonly dirtyFlag = DirtyFlag.METADATA;

    @NetworkField({ serializer: BuiltInSerializers.Map })
    public items: Map<string, number>;

    constructor(items: Map<string, number>) {
        super();
        this.items = items;
    }

    static Builder = class implements AutoserdesBuilder<InventoryComponent> {
        private _items: Map<string, number> = new Map();

        static create() { return new this(); }

        static fromData(data: DeserializedData) {
            return this.create().withItems(data.items as Map<string, number>);
        }

        withItems(items: Map<string, number>) { this._items = items; return this; }

        build() { return new InventoryComponent(this._items); }
    };
}

// Test component: with Set serializer
@Networked()
class TagsComponent extends BaseComponent {
    static readonly dirtyFlag = DirtyFlag.METADATA;

    @NetworkField({ serializer: BuiltInSerializers.Set })
    public tags: Set<string>;

    constructor(tags: Set<string>) {
        super();
        this.tags = tags;
    }

    static Builder = class implements AutoserdesBuilder<TagsComponent> {
        private _tags: Set<string> = new Set();

        static create() { return new this(); }

        static fromData(data: DeserializedData) {
            return this.create().withTags(data.tags as Set<string>);
        }

        withTags(tags: Set<string>) { this._tags = tags; return this; }

        build() { return new TagsComponent(this._tags); }
    };
}

// Test component: with Date serializer
@Networked()
class TimestampComponent extends BaseComponent {
    static readonly dirtyFlag = DirtyFlag.METADATA;

    @NetworkField({ serializer: BuiltInSerializers.Date })
    public createdAt: Date;

    constructor(createdAt: Date) {
        super();
        this.createdAt = createdAt;
    }

    static Builder = class implements AutoserdesBuilder<TimestampComponent> {
        private _createdAt: Date = new Date();

        static create() { return new this(); }

        static fromData(data: DeserializedData) {
            return this.create().withCreatedAt(data.createdAt as Date);
        }

        withCreatedAt(createdAt: Date) { this._createdAt = createdAt; return this; }

        build() { return new TimestampComponent(this._createdAt); }
    };
}

// Test component: with ownership configuration
@Networked({ ownership: OwnershipPresets.CLIENT_AUTHORITATIVE })
class PlayerInputComponent extends BaseComponent {
    static readonly dirtyFlag = DirtyFlag.POSITION;

    @NetworkField()
    public dx: number;

    @NetworkField()
    public dy: number;

    constructor(dx: number, dy: number) {
        super();
        this.dx = dx;
        this.dy = dy;
    }

    static Builder = class implements AutoserdesBuilder<PlayerInputComponent> {
        private _dx = 0;
        private _dy = 0;

        static create() { return new this(); }

        static fromData(data: DeserializedData) {
            return this.create()
                .withDx(data.dx as number)
                .withDy(data.dy as number);
        }

        withDx(dx: number) { this._dx = dx; return this; }
        withDy(dy: number) { this._dy = dy; return this; }

        build() { return new PlayerInputComponent(this._dx, this._dy); }
    };
}

// Test component: with network mutators
@Networked()
class MutatorTestComponent extends BaseComponent {
    static readonly dirtyFlag = DirtyFlag.POSITION;

    @NetworkField()
    public value: number;

    constructor(value: number) {
        super();
        this.value = value;
    }

    @NetworkMutator()
    static setValue(draft: MutatorTestComponent, newValue: number): MutatorResult {
        const maxValue = 100;
        if (newValue > maxValue) {
            return { success: false, reason: `value ${newValue} exceeds max ${maxValue}` };
        }
        draft.value = newValue;
        return { success: true };
    }

    @NetworkMutator()
    static reset(draft: MutatorTestComponent): MutatorResult {
        draft.value = 0;
        return { success: true };
    }

    static Builder = class implements AutoserdesBuilder<MutatorTestComponent> {
        private _value = 0;

        static create() { return new this(); }

        static fromData(data: DeserializedData) {
            return this.create().withValue(data.value as number);
        }

        withValue(value: number) { this._value = value; return this; }

        build() { return new MutatorTestComponent(this._value); }
    };
}

// Test component: skipped field
@Networked()
class CachedComponent extends BaseComponent {
    static readonly dirtyFlag = DirtyFlag.METADATA;

    @NetworkField()
    public value: number;

    @NetworkField({ skip: true })
    public cachedResult: string;

    constructor(value: number) {
        super();
        this.value = value;
        this.cachedResult = `cached-${value}`;
    }

    static Builder = class implements AutoserdesBuilder<CachedComponent> {
        private _value = 0;

        static create() { return new this(); }

        static fromData(data: DeserializedData) {
            return this.create().withValue(data.value as number);
        }

        withValue(value: number) { this._value = value; return this; }

        build() { return new CachedComponent(this._value); }
    };
}

describe('Autoserdes', () => {
    describe('@Networked() decorator', () => {
        it('should register component in SerializationRegistry', () => {
            expect(SerializationRegistry.isRegistered('PositionComponent')).to.be.true;
        });

        it('should derive type from class name', () => {
            const component = PositionComponent.Builder.create().withX(10).withY(20).build();
            expect(component.type).to.equal('PositionComponent');
        });

        it('should mark class as networked', () => {
            expect(isNetworked(PositionComponent)).to.be.true;
        });

        it('should apply ownership from options', () => {
            expect((PlayerInputComponent as any).ownership).to.deep.equal(
                OwnershipPresets.CLIENT_AUTHORITATIVE
            );
        });

        it('should throw if Builder is missing', () => {
            expect(() => {
                @Networked()
                class NoBuilderComponent extends BaseComponent {}
            }).to.throw(/must have a static Builder class/);
        });

        it('should throw if Builder.create is missing', () => {
            expect(() => {
                @Networked()
                class NoCreateComponent extends BaseComponent {
                    static Builder = class {
                        static fromData(data: any) { return new this(); }
                        build() { return new NoCreateComponent(); }
                    };
                }
            }).to.throw(/must have a static create\(\) method/);
        });

        it('should throw if Builder.fromData is missing', () => {
            expect(() => {
                @Networked()
                class NoFromDataComponent extends BaseComponent {
                    static Builder = class {
                        static create() { return new this(); }
                        build() { return new NoFromDataComponent(); }
                    };
                }
            }).to.throw(/must have a static fromData\(data\) method/);
        });
    });

    describe('@NetworkField() decorator', () => {
        it('should register fields on component', () => {
            const fields = getNetworkFields(PositionComponent);
            const fieldNames = fields.map(f => f.fieldName);
            expect(fieldNames).to.include('x');
            expect(fieldNames).to.include('y');
        });

        it('should support custom serializers', () => {
            const fields = getNetworkFields(InventoryComponent);
            const itemsField = fields.find(f => f.fieldName === 'items');
            expect(itemsField?.options?.serializer).to.equal(BuiltInSerializers.Map);
        });

        it('should support skip option', () => {
            const fields = getNetworkFields(CachedComponent);
            const cachedField = fields.find(f => f.fieldName === 'cachedResult');
            expect(cachedField?.options?.skip).to.be.true;
        });
    });

    describe('autoSerializeComponent()', () => {
        it('should serialize simple component', () => {
            const component = PositionComponent.Builder.create().withX(10).withY(20).build();
            const serialized = autoSerializeComponent(component);

            expect(serialized.type).to.equal('PositionComponent');
            expect(serialized.x).to.equal(10);
            expect(serialized.y).to.equal(20);
        });

        it('should serialize Map using custom serializer', () => {
            const items = new Map([['sword', 1], ['potion', 5]]);
            const component = InventoryComponent.Builder.create().withItems(items).build();
            const serialized = autoSerializeComponent(component);

            expect(serialized.type).to.equal('InventoryComponent');
            expect(Array.isArray(serialized.items)).to.be.true;
            expect(serialized.items).to.deep.equal([['sword', 1], ['potion', 5]]);
        });

        it('should serialize Set using custom serializer', () => {
            const tags = new Set(['player', 'npc', 'hostile']);
            const component = TagsComponent.Builder.create().withTags(tags).build();
            const serialized = autoSerializeComponent(component);

            expect(serialized.type).to.equal('TagsComponent');
            expect(Array.isArray(serialized.tags)).to.be.true;
            expect(serialized.tags).to.have.members(['player', 'npc', 'hostile']);
        });

        it('should serialize Date using custom serializer', () => {
            const date = new Date('2024-01-15T12:00:00Z');
            const component = TimestampComponent.Builder.create().withCreatedAt(date).build();
            const serialized = autoSerializeComponent(component);

            expect(serialized.type).to.equal('TimestampComponent');
            expect(typeof serialized.createdAt).to.equal('string');
            expect(serialized.createdAt).to.equal('2024-01-15T12:00:00.000Z');
        });

        it('should skip fields marked with skip option', () => {
            const component = CachedComponent.Builder.create().withValue(42).build();
            const serialized = autoSerializeComponent(component);

            expect(serialized.value).to.equal(42);
            expect(serialized.cachedResult).to.be.undefined;
        });

        it('should throw for unregistered component', () => {
            class UnregisteredComponent extends BaseComponent {
                constructor() { super(); }
            }
            const component = new UnregisteredComponent();

            expect(() => autoSerializeComponent(component)).to.throw(/not registered/);
        });
    });

    describe('autoDeserializeComponent()', () => {
        it('should deserialize simple component', () => {
            const serialized = { type: 'PositionComponent', x: 10, y: 20 };
            const component = autoDeserializeComponent(serialized) as PositionComponent;

            expect(component.type).to.equal('PositionComponent');
            expect(component.x).to.equal(10);
            expect(component.y).to.equal(20);
        });

        it('should deserialize Map using custom serializer', () => {
            const serialized = { 
                type: 'InventoryComponent', 
                items: [['sword', 1], ['potion', 5]] 
            };
            const component = autoDeserializeComponent(serialized) as InventoryComponent;

            expect(component.items instanceof Map).to.be.true;
            expect(component.items.get('sword')).to.equal(1);
            expect(component.items.get('potion')).to.equal(5);
        });

        it('should deserialize Set using custom serializer', () => {
            const serialized = { 
                type: 'TagsComponent', 
                tags: ['player', 'npc', 'hostile'] 
            };
            const component = autoDeserializeComponent(serialized) as TagsComponent;

            expect(component.tags instanceof Set).to.be.true;
            expect(component.tags.has('player')).to.be.true;
            expect(component.tags.has('npc')).to.be.true;
            expect(component.tags.has('hostile')).to.be.true;
        });

        it('should deserialize Date using custom serializer', () => {
            const serialized = { 
                type: 'TimestampComponent', 
                createdAt: '2024-01-15T12:00:00.000Z' 
            };
            const component = autoDeserializeComponent(serialized) as TimestampComponent;

            expect(component.createdAt instanceof Date).to.be.true;
            expect(component.createdAt.toISOString()).to.equal('2024-01-15T12:00:00.000Z');
        });

        it('should throw for unregistered component type', () => {
            const serialized = { type: 'UnknownComponent', data: 'test' };
            expect(() => autoDeserializeComponent(serialized)).to.throw(/not registered/);
        });
    });

    describe('Roundtrip serialization', () => {
        it('should preserve simple component data through roundtrip', () => {
            const original = PositionComponent.Builder.create().withX(42).withY(99).build();
            const serialized = autoSerializeComponent(original);
            const restored = autoDeserializeComponent(serialized) as PositionComponent;

            expect(restored.x).to.equal(original.x);
            expect(restored.y).to.equal(original.y);
        });

        it('should preserve Map data through roundtrip', () => {
            const items = new Map([['key1', 100], ['key2', 200]]);
            const original = InventoryComponent.Builder.create().withItems(items).build();
            const serialized = autoSerializeComponent(original);
            const restored = autoDeserializeComponent(serialized) as InventoryComponent;

            expect(restored.items.get('key1')).to.equal(100);
            expect(restored.items.get('key2')).to.equal(200);
        });

        it('should preserve Set data through roundtrip', () => {
            const tags = new Set(['a', 'b', 'c']);
            const original = TagsComponent.Builder.create().withTags(tags).build();
            const serialized = autoSerializeComponent(original);
            const restored = autoDeserializeComponent(serialized) as TagsComponent;

            expect(restored.tags.has('a')).to.be.true;
            expect(restored.tags.has('b')).to.be.true;
            expect(restored.tags.has('c')).to.be.true;
            expect(restored.tags.size).to.equal(3);
        });

        it('should preserve Date data through roundtrip', () => {
            const date = new Date('2024-06-15T08:30:00Z');
            const original = TimestampComponent.Builder.create().withCreatedAt(date).build();
            const serialized = autoSerializeComponent(original);
            const restored = autoDeserializeComponent(serialized) as TimestampComponent;

            expect(restored.createdAt.getTime()).to.equal(date.getTime());
        });
    });

    describe('canAutoSerialize()', () => {
        it('should return true for registered component', () => {
            const component = PositionComponent.Builder.create().withX(0).withY(0).build();
            expect(canAutoSerialize(component)).to.be.true;
        });

        it('should return false for unregistered component', () => {
            class UnregisteredComponent extends BaseComponent {
                constructor() { super(); }
            }
            const component = new UnregisteredComponent();
            expect(canAutoSerialize(component)).to.be.false;
        });
    });

    describe('SerializationRegistry', () => {
        it('should track all registered types', () => {
            const types = SerializationRegistry.getAllTypes();
            expect(types).to.include('PositionComponent');
            expect(types).to.include('InventoryComponent');
            expect(types).to.include('TagsComponent');
        });

        it('should store builder class reference', () => {
            const metadata = SerializationRegistry.getComponentMetadata('PositionComponent');
            expect(metadata?.builderClass).to.equal(PositionComponent.Builder);
        });

        // Note: We intentionally don't test SerializationRegistry.clear() because
        // it would break other tests that rely on decorator-based registration.
        // The clear() method exists for test isolation but is trivial (Map.clear()).
    });

    describe('BuiltInSerializers', () => {
        describe('Map serializer', () => {
            it('should serialize Map to array of entries', () => {
                const map = new Map([['a', 1], ['b', 2]]);
                const serialized = BuiltInSerializers.Map.serialize(map);
                expect(serialized).to.deep.equal([['a', 1], ['b', 2]]);
            });

            it('should deserialize array of entries to Map', () => {
                const data = [['a', 1], ['b', 2]];
                const map = BuiltInSerializers.Map.deserialize(data);
                expect(map instanceof Map).to.be.true;
                expect(map.get('a')).to.equal(1);
            });
        });

        describe('Set serializer', () => {
            it('should serialize Set to array', () => {
                const set = new Set(['x', 'y', 'z']);
                const serialized = BuiltInSerializers.Set.serialize(set);
                expect(serialized).to.have.members(['x', 'y', 'z']);
            });

            it('should deserialize array to Set', () => {
                const data = ['x', 'y', 'z'];
                const set = BuiltInSerializers.Set.deserialize(data);
                expect(set instanceof Set).to.be.true;
                expect(set.has('x')).to.be.true;
            });
        });

        describe('Date serializer', () => {
            it('should serialize Date to ISO string', () => {
                const date = new Date('2024-03-20T10:00:00Z');
                const serialized = BuiltInSerializers.Date.serialize(date);
                expect(serialized).to.equal('2024-03-20T10:00:00.000Z');
            });

            it('should deserialize ISO string to Date', () => {
                const data = '2024-03-20T10:00:00.000Z';
                const date = BuiltInSerializers.Date.deserialize(data);
                expect(date instanceof Date).to.be.true;
                expect(date.toISOString()).to.equal(data);
            });
        });
    });

    describe('@NetworkMutator() decorator', () => {
        it('should register mutators on component', () => {
            const metadata = SerializationRegistry.getComponentMetadata('MutatorTestComponent');
            expect(metadata).to.not.be.undefined;
            expect(metadata?.mutators.size).to.be.greaterThan(0);
        });

        it('should store mutator function reference', () => {
            const mutatorFn = SerializationRegistry.getMutator('MutatorTestComponent', 'setValue');
            expect(mutatorFn).to.not.be.null;
            expect(typeof mutatorFn).to.equal('function');
        });

        it('should register multiple mutators', () => {
            const metadata = SerializationRegistry.getComponentMetadata('MutatorTestComponent');
            expect(metadata?.mutators.has('setValue')).to.be.true;
            expect(metadata?.mutators.has('reset')).to.be.true;
        });
    });

    describe('MutatorResult', () => {
        it('should allow success result', () => {
            const result = MutatorTestComponent.setValue({} as any, 50);
            expect(result.success).to.be.true;
        });

        it('should allow failure result with reason', () => {
            const result = MutatorTestComponent.setValue({} as any, 200); // exceeds max
            expect(result.success).to.be.false;
            if (!result.success) {
                expect(result.reason).to.include('exceeds');
            }
        });
    });
});

