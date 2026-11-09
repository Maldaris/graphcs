import 'reflect-metadata';
import { describe, it } from 'mocha';
import { expect } from 'chai';
import {
    BaseEvent,
    GameEvent,
    EventField,
    EventBuilder,
    EventRegistry,
    serializeEvent,
    deserializeEvent,
    canSerializeEvent,
    SerializedEvent,
} from '../../src/utils/EventTypes';
import { EntityId } from '../../src/utils/EntityId';
import { BuiltInSerializers } from '../../src/serialization/registry';

// ============================================
// Test Events - Local Only
// ============================================

@GameEvent()
class LocalCollisionEvent extends BaseEvent {
    constructor(
        public readonly entityA: EntityId,
        public readonly entityB: EntityId,
        sourceEntityId?: EntityId
    ) {
        super(sourceEntityId, true);
    }
}

// ============================================
// Test Events - Networkable
// ============================================

@GameEvent({ networkable: true })
class SpawnRequestEvent extends BaseEvent {
    @EventField() readonly x: number;
    @EventField() readonly y: number;
    @EventField() readonly entityType: string;

    constructor(x: number, y: number, entityType: string, sourceEntityId?: EntityId) {
        super(sourceEntityId, false);
        this.x = x;
        this.y = y;
        this.entityType = entityType;
    }

    static Builder = class implements EventBuilder<SpawnRequestEvent> {
        private _x = 0;
        private _y = 0;
        private _entityType = '';
        private _sourceEntityId?: EntityId;

        static create() { return new this(); }

        static fromData(data: Record<string, unknown>) {
            return this.create()
                .withX(data.x as number)
                .withY(data.y as number)
                .withEntityType(data.entityType as string)
                .withSourceEntityId(data.sourceEntityId as EntityId | undefined);
        }

        withX(x: number) { this._x = x; return this; }
        withY(y: number) { this._y = y; return this; }
        withEntityType(type: string) { this._entityType = type; return this; }
        withSourceEntityId(id?: EntityId) { this._sourceEntityId = id; return this; }

        build(): SpawnRequestEvent {
            return new SpawnRequestEvent(
                this._x, 
                this._y, 
                this._entityType, 
                this._sourceEntityId
            );
        }
    };
}

@GameEvent({ networkable: true })
class InputEvent extends BaseEvent {
    @EventField() readonly action: 'press' | 'release';
    @EventField() readonly key: string;
    @EventField() readonly modifiers: { ctrl: boolean; shift: boolean; alt: boolean };

    constructor(
        action: 'press' | 'release',
        key: string,
        modifiers: { ctrl: boolean; shift: boolean; alt: boolean },
        sourceEntityId?: EntityId
    ) {
        super(sourceEntityId, false);
        this.action = action;
        this.key = key;
        this.modifiers = modifiers;
    }

    static Builder = class implements EventBuilder<InputEvent> {
        private _action: 'press' | 'release' = 'press';
        private _key = '';
        private _modifiers = { ctrl: false, shift: false, alt: false };
        private _sourceEntityId?: EntityId;

        static create() { return new this(); }

        static fromData(data: Record<string, unknown>) {
            return this.create()
                .withAction(data.action as 'press' | 'release')
                .withKey(data.key as string)
                .withModifiers(data.modifiers as { ctrl: boolean; shift: boolean; alt: boolean })
                .withSourceEntityId(data.sourceEntityId as EntityId | undefined);
        }

        withAction(action: 'press' | 'release') { this._action = action; return this; }
        withKey(key: string) { this._key = key; return this; }
        withModifiers(m: { ctrl: boolean; shift: boolean; alt: boolean }) { this._modifiers = m; return this; }
        withSourceEntityId(id?: EntityId) { this._sourceEntityId = id; return this; }

        build(): InputEvent {
            return new InputEvent(this._action, this._key, this._modifiers, this._sourceEntityId);
        }
    };
}

// Test event with custom serializer
@GameEvent({ networkable: true })
class TagUpdateEvent extends BaseEvent {
    @EventField({ serializer: BuiltInSerializers.Set }) 
    readonly tags: Set<string>;

    constructor(tags: Set<string>, sourceEntityId?: EntityId) {
        super(sourceEntityId, false);
        this.tags = tags;
    }

    static Builder = class implements EventBuilder<TagUpdateEvent> {
        private _tags: Set<string> = new Set();
        private _sourceEntityId?: EntityId;

        static create() { return new this(); }

        static fromData(data: Record<string, unknown>) {
            return this.create()
                .withTags(data.tags as Set<string>)
                .withSourceEntityId(data.sourceEntityId as EntityId | undefined);
        }

        withTags(tags: Set<string>) { this._tags = tags; return this; }
        withSourceEntityId(id?: EntityId) { this._sourceEntityId = id; return this; }

        build(): TagUpdateEvent {
            return new TagUpdateEvent(this._tags, this._sourceEntityId);
        }
    };
}

// Test event with skipped field
@GameEvent({ networkable: true })
class TimedEvent extends BaseEvent {
    @EventField() readonly eventName: string;
    @EventField({ skip: true }) readonly localTimestamp: number;

    constructor(eventName: string, sourceEntityId?: EntityId) {
        super(sourceEntityId, false);
        this.eventName = eventName;
        this.localTimestamp = performance.now(); // Local-only, not serialized
    }

    static Builder = class implements EventBuilder<TimedEvent> {
        private _eventName = '';
        private _sourceEntityId?: EntityId;

        static create() { return new this(); }

        static fromData(data: Record<string, unknown>) {
            return this.create()
                .withEventName(data.eventName as string)
                .withSourceEntityId(data.sourceEntityId as EntityId | undefined);
        }

        withEventName(name: string) { this._eventName = name; return this; }
        withSourceEntityId(id?: EntityId) { this._sourceEntityId = id; return this; }

        build(): TimedEvent {
            return new TimedEvent(this._eventName, this._sourceEntityId);
        }
    };
}

// ============================================
// Tests
// ============================================

describe('Event Serialization', () => {
    describe('@GameEvent() decorator', () => {
        it('should register local-only event in EventRegistry', () => {
            expect(EventRegistry.isRegistered(LocalCollisionEvent)).to.be.true;
        });

        it('should register networkable event in EventRegistry', () => {
            expect(EventRegistry.isRegistered(SpawnRequestEvent)).to.be.true;
        });

        it('should derive event type from class name', () => {
            const metadata = EventRegistry.getMetadata(SpawnRequestEvent);
            expect(metadata?.eventType).to.equal('SpawnRequestEvent');
        });

        it('should mark local event as not networkable', () => {
            expect(EventRegistry.isNetworkable(LocalCollisionEvent)).to.be.false;
        });

        it('should mark networkable event as networkable', () => {
            expect(EventRegistry.isNetworkable(SpawnRequestEvent)).to.be.true;
        });

        it('should store builder class for networkable events', () => {
            const metadata = EventRegistry.getMetadata(SpawnRequestEvent);
            expect(metadata?.builderClass).to.equal(SpawnRequestEvent.Builder);
        });

        it('should throw if networkable event has no Builder', () => {
            expect(() => {
                @GameEvent({ networkable: true })
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                class NoBuilderEvent extends BaseEvent {
                    constructor() { super(); }
                }
            }).to.throw(/requires a static Builder class/);
        });

        it('should throw if Builder.create is missing', () => {
            expect(() => {
                @GameEvent({ networkable: true })
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                class NoCreateEvent extends BaseEvent {
                    static Builder = class {
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars
                        static fromData(data: any) { return new this(); }
                        build() { return new NoCreateEvent(); }
                    };
                }
            }).to.throw(/must have a static create\(\) method/);
        });

        it('should throw if Builder.fromData is missing', () => {
            expect(() => {
                @GameEvent({ networkable: true })
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                class NoFromDataEvent extends BaseEvent {
                    static Builder = class {
                        static create() { return new this(); }
                        build() { return new NoFromDataEvent(); }
                    };
                }
            }).to.throw(/must have a static fromData\(data\) method/);
        });
    });

    describe('@EventField() decorator', () => {
        it('should collect field metadata for networkable events', () => {
            const metadata = EventRegistry.getMetadata(SpawnRequestEvent);
            const fieldNames = metadata?.fields?.map(f => f.fieldName);
            expect(fieldNames).to.include('x');
            expect(fieldNames).to.include('y');
            expect(fieldNames).to.include('entityType');
        });

        it('should support custom serializers', () => {
            const metadata = EventRegistry.getMetadata(TagUpdateEvent);
            const tagsField = metadata?.fields?.find(f => f.fieldName === 'tags');
            expect(tagsField?.options?.serializer).to.equal(BuiltInSerializers.Set);
        });

        it('should support skip option', () => {
            const metadata = EventRegistry.getMetadata(TimedEvent);
            const localField = metadata?.fields?.find(f => f.fieldName === 'localTimestamp');
            expect(localField?.options?.skip).to.be.true;
        });
    });

    describe('EventRegistry', () => {
        it('should get metadata by event class', () => {
            const metadata = EventRegistry.getMetadata(SpawnRequestEvent);
            expect(metadata).to.not.be.undefined;
            expect(metadata?.eventType).to.equal('SpawnRequestEvent');
        });

        it('should get metadata by type name', () => {
            const metadata = EventRegistry.getByType('SpawnRequestEvent');
            expect(metadata).to.not.be.undefined;
            expect(metadata?.eventClass).to.equal(SpawnRequestEvent);
        });

        it('should return undefined for unregistered class', () => {
            class UnregisteredEvent extends BaseEvent {}
            expect(EventRegistry.getMetadata(UnregisteredEvent)).to.be.undefined;
        });

        it('should return undefined for unknown type name', () => {
            expect(EventRegistry.getByType('UnknownEvent')).to.be.undefined;
        });

        it('should get event type name for class', () => {
            expect(EventRegistry.getEventType(SpawnRequestEvent)).to.equal('SpawnRequestEvent');
        });

        it('should return all registered event classes', () => {
            const classes = EventRegistry.getAllEventClasses();
            expect(classes).to.include(LocalCollisionEvent);
            expect(classes).to.include(SpawnRequestEvent);
            expect(classes).to.include(InputEvent);
        });

        it('should return only networkable event classes', () => {
            const networkable = EventRegistry.getNetworkableEventClasses();
            expect(networkable).to.include(SpawnRequestEvent);
            expect(networkable).to.include(InputEvent);
            expect(networkable).to.not.include(LocalCollisionEvent);
        });
    });

    describe('serializeEvent()', () => {
        it('should serialize simple networkable event', () => {
            const event = new SpawnRequestEvent(100, 200, 'box', 'player-123');
            const serialized = serializeEvent(event);

            expect(serialized.type).to.equal('SpawnRequestEvent');
            expect(serialized.x).to.equal(100);
            expect(serialized.y).to.equal(200);
            expect(serialized.entityType).to.equal('box');
            expect(serialized.sourceEntityId).to.equal('player-123');
            expect(serialized.bubbles).to.equal(false);
        });

        it('should serialize event with nested object', () => {
            const event = new InputEvent('press', 'W', { ctrl: true, shift: false, alt: true });
            const serialized = serializeEvent(event);

            expect(serialized.type).to.equal('InputEvent');
            expect(serialized.action).to.equal('press');
            expect(serialized.key).to.equal('W');
            expect(serialized.modifiers).to.deep.equal({ ctrl: true, shift: false, alt: true });
        });

        it('should serialize Set using custom serializer', () => {
            const tags = new Set(['enemy', 'boss', 'flying']);
            const event = new TagUpdateEvent(tags);
            const serialized = serializeEvent(event);

            expect(serialized.type).to.equal('TagUpdateEvent');
            expect(Array.isArray(serialized.tags)).to.be.true;
            expect(serialized.tags).to.have.members(['enemy', 'boss', 'flying']);
        });

        it('should skip fields marked with skip option', () => {
            const event = new TimedEvent('test-event');
            const serialized = serializeEvent(event);

            expect(serialized.eventName).to.equal('test-event');
            expect(serialized.localTimestamp).to.be.undefined;
        });

        it('should throw for unregistered event', () => {
            class UnregisteredEvent extends BaseEvent {
                constructor() { super(); }
            }
            const event = new UnregisteredEvent();

            expect(() => serializeEvent(event)).to.throw(/not registered/);
        });

        it('should throw for non-networkable event', () => {
            const event = new LocalCollisionEvent('entity-a', 'entity-b');

            expect(() => serializeEvent(event)).to.throw(/not networkable/);
        });
    });

    describe('deserializeEvent()', () => {
        it('should deserialize simple event', () => {
            const serialized: SerializedEvent = {
                type: 'SpawnRequestEvent',
                x: 50,
                y: 75,
                entityType: 'player',
                sourceEntityId: 'source-456',
                bubbles: false,
            };
            const event = deserializeEvent(serialized) as SpawnRequestEvent;

            expect(event).to.be.instanceOf(SpawnRequestEvent);
            expect(event.x).to.equal(50);
            expect(event.y).to.equal(75);
            expect(event.entityType).to.equal('player');
            expect(event.sourceEntityId).to.equal('source-456');
        });

        it('should deserialize event with nested object', () => {
            const serialized: SerializedEvent = {
                type: 'InputEvent',
                action: 'release',
                key: 'Space',
                modifiers: { ctrl: false, shift: true, alt: false },
                sourceEntityId: undefined,
                bubbles: false,
            };
            const event = deserializeEvent(serialized) as InputEvent;

            expect(event).to.be.instanceOf(InputEvent);
            expect(event.action).to.equal('release');
            expect(event.key).to.equal('Space');
            expect(event.modifiers.shift).to.be.true;
        });

        it('should deserialize Set using custom serializer', () => {
            const serialized: SerializedEvent = {
                type: 'TagUpdateEvent',
                tags: ['a', 'b', 'c'],
                sourceEntityId: undefined,
                bubbles: false,
            };
            const event = deserializeEvent(serialized) as TagUpdateEvent;

            expect(event.tags instanceof Set).to.be.true;
            expect(event.tags.has('a')).to.be.true;
            expect(event.tags.has('b')).to.be.true;
            expect(event.tags.has('c')).to.be.true;
        });

        it('should throw for unknown event type', () => {
            const serialized = { type: 'UnknownEventType', data: 'test' };
            expect(() => deserializeEvent(serialized)).to.throw(/Unknown event type/);
        });

        it('should throw for non-networkable event type', () => {
            // LocalCollisionEvent is registered but not networkable
            // We need to simulate this - the registry won't allow deserialization
            const serialized = { type: 'LocalCollisionEvent', entityA: 'a', entityB: 'b' };
            expect(() => deserializeEvent(serialized)).to.throw(/not networkable/);
        });
    });

    describe('canSerializeEvent()', () => {
        it('should return true for networkable event', () => {
            const event = new SpawnRequestEvent(0, 0, 'test');
            expect(canSerializeEvent(event)).to.be.true;
        });

        it('should return false for local-only event', () => {
            const event = new LocalCollisionEvent('a', 'b');
            expect(canSerializeEvent(event)).to.be.false;
        });

        it('should return false for unregistered event', () => {
            class UnregisteredEvent extends BaseEvent {}
            const event = new UnregisteredEvent();
            expect(canSerializeEvent(event)).to.be.false;
        });
    });

    describe('Roundtrip serialization', () => {
        it('should preserve simple event data through roundtrip', () => {
            const original = new SpawnRequestEvent(123, 456, 'enemy', 'player-1');
            const serialized = serializeEvent(original);
            const restored = deserializeEvent(serialized) as SpawnRequestEvent;

            expect(restored.x).to.equal(original.x);
            expect(restored.y).to.equal(original.y);
            expect(restored.entityType).to.equal(original.entityType);
            expect(restored.sourceEntityId).to.equal(original.sourceEntityId);
        });

        it('should preserve nested object data through roundtrip', () => {
            const original = new InputEvent('press', 'E', { ctrl: true, shift: true, alt: false });
            const serialized = serializeEvent(original);
            const restored = deserializeEvent(serialized) as InputEvent;

            expect(restored.action).to.equal(original.action);
            expect(restored.key).to.equal(original.key);
            expect(restored.modifiers).to.deep.equal(original.modifiers);
        });

        it('should preserve Set data through roundtrip', () => {
            const tags = new Set(['tag1', 'tag2', 'tag3']);
            const original = new TagUpdateEvent(tags);
            const serialized = serializeEvent(original);
            const restored = deserializeEvent(serialized) as TagUpdateEvent;

            expect(restored.tags.size).to.equal(original.tags.size);
            for (const tag of original.tags) {
                expect(restored.tags.has(tag)).to.be.true;
            }
        });

        it('should preserve base event properties through roundtrip', () => {
            const original = new SpawnRequestEvent(0, 0, 'test', 'source-id');
            const serialized = serializeEvent(original);
            const restored = deserializeEvent(serialized) as SpawnRequestEvent;

            expect(restored.sourceEntityId).to.equal(original.sourceEntityId);
            expect(restored.bubbles).to.equal(original.bubbles);
        });

        it('should handle undefined sourceEntityId through roundtrip', () => {
            const original = new SpawnRequestEvent(10, 20, 'item');
            const serialized = serializeEvent(original);
            const restored = deserializeEvent(serialized) as SpawnRequestEvent;

            expect(restored.sourceEntityId).to.be.undefined;
        });
    });

    describe('BaseEvent', () => {
        it('should create event with default values', () => {
            const event = new LocalCollisionEvent('a', 'b');
            expect(event.bubbles).to.be.true; // default
            expect(event.propagationStopped).to.be.false;
            expect(event.timestamp).to.be.a('number');
        });

        it('should create event with custom sourceEntityId', () => {
            const event = new LocalCollisionEvent('a', 'b', 'source-123');
            expect(event.sourceEntityId).to.equal('source-123');
        });

        it('should create event with custom bubbles value', () => {
            const event = new SpawnRequestEvent(0, 0, 'test'); // bubbles = false
            expect(event.bubbles).to.be.false;
        });

        it('should support stopPropagation()', () => {
            const event = new LocalCollisionEvent('a', 'b');
            expect(event.propagationStopped).to.be.false;
            
            event.stopPropagation();
            
            expect(event.propagationStopped).to.be.true;
        });

        it('should set timestamp on creation', () => {
            const before = Date.now();
            const event = new LocalCollisionEvent('a', 'b');
            const after = Date.now();

            expect(event.timestamp).to.be.at.least(before);
            expect(event.timestamp).to.be.at.most(after);
        });
    });

    describe('JSON wire format', () => {
        it('should produce valid JSON when stringified', () => {
            const event = new SpawnRequestEvent(100, 200, 'box');
            const serialized = serializeEvent(event);
            const json = JSON.stringify(serialized);
            const parsed = JSON.parse(json);

            expect(parsed.type).to.equal('SpawnRequestEvent');
            expect(parsed.x).to.equal(100);
            expect(parsed.y).to.equal(200);
        });

        it('should roundtrip through JSON', () => {
            const original = new InputEvent('press', 'A', { ctrl: true, shift: false, alt: true });
            const serialized = serializeEvent(original);
            const json = JSON.stringify(serialized);
            const parsed = JSON.parse(json) as SerializedEvent;
            const restored = deserializeEvent(parsed) as InputEvent;

            expect(restored.action).to.equal(original.action);
            expect(restored.key).to.equal(original.key);
            expect(restored.modifiers).to.deep.equal(original.modifiers);
        });
    });
});

