# GraphCS

Hierarchical entity graph component system with networking, serialization, and multiplayer state replication.

## Overview

GraphCS is a specialized Entity Component System (ECS) designed for multiplayer games with complex containment hierarchies. It combines the performance benefits of traditional ECS with DOM-like parent-child relationships—ideal for games with stations, rooms, containers, and inventories.

### Key Features

- **Hierarchical Entity Graph** — Entities form a tree structure with parent-child relationships and named slots
- **Dirty Flag Tracking** — Bitflag-based change detection with child propagation for efficient system updates
- **Immutable Operations** — All mutations go through an operation executor using Immer for safe, trackable state changes
- **Network Replication** — Full client/server architecture with state channels, mutators, and events
- **Decorator-Based Serialization** — `@Networked()`, `@NetworkField()`, and builder-based deserialization
- **Component Ownership** — Fine-grained read/write authority for multiplayer authorization
- **Projections** — Specialized indexes (spatial, component-based) for efficient queries
- **Rendering Protocol** — Abstract components and commands for backend-agnostic rendering
- **Persistence** — SQLite-based map storage and loading

## Installation

GraphCS is published as a private package on GitHub Packages. Add this to the
consuming project's `.npmrc`:

```text
@maldaris:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

`NODE_AUTH_TOKEN` must be a GitHub token with `read:packages`. Do not commit
the token.

```bash
npm install @maldaris/graphcs
```

Required peer dependency:

```bash
npm install reflect-metadata
```

Import `reflect-metadata` at your entry point:

```typescript
import 'reflect-metadata';
```

## Core Concepts

### World

The `World` is the central orchestrator managing entities, systems, projections, and events:

```typescript
import { World } from '@maldaris/graphcs';

const world = new World();

// Access the root entity
const root = world.root;

// Get entities
const entity = world.getEntity(entityId);

// Register systems and projections
world.registerSystem(mySystem);
world.registerProjection(new SpatialProjection(PositionComponent, 50));

// Run the update loop
function gameLoop(dt: number) {
  world.update(dt);
  requestAnimationFrame(() => gameLoop(1/60));
}
```

### Entities

Entities are nodes in a hierarchical graph with parent-child relationships and named slots:

```typescript
import { Entity } from '@maldaris/graphcs';

// Create entities with hierarchy
const station = new Entity();
const room = new Entity(undefined, station);     // room is child of station
const tile = new Entity(undefined, room);        // tile is child of room

// Named slots for inventories/equipment
entity.registerSlot('leftHand');
entity.registerSlot('belt_0');
entity.setChildInSlot('leftHand', toolEntity);

// Component access uses class references (type-safe)
const pos = entity.getComponent(PositionComponent);
entity.addComponent(new HealthComponent(100));

// Dirty flag tracking
entity.markDirty(DirtyFlag.POSITION);
```

### Components

Components are data containers extending `BaseComponent`. Use decorators for network serialization:

```typescript
import { 
  BaseComponent, 
  DirtyFlag, 
  Networked, 
  NetworkField,
  BuiltInSerializers 
} from '@maldaris/graphcs';

@Networked()
class PositionComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.POSITION;

  constructor(
    public x: number = 0,
    public y: number = 0
  ) {
    super();
  }

  // Builder pattern required for @Networked components
  static Builder = class {
    _x = 0;
    _y = 0;

    static create() { return new this(); }
    static fromData(data: DeserializedData) {
      return this.create()
        .withX(data.x as number)
        .withY(data.y as number);
    }

    withX(v: number) { this._x = v; return this; }
    withY(v: number) { this._y = v; return this; }
    build() { return new PositionComponent(this._x, this._y); }
  };

  @NetworkField()
  get xField() { return this.x; }

  @NetworkField()
  get yField() { return this.y; }
}
```

For complex types, use built-in serializers:

```typescript
@NetworkField({ serializer: BuiltInSerializers.Map })
metadata: Map<string, any>;

@NetworkField({ serializer: BuiltInSerializers.Set })
tags: Set<string>;
```

### Systems

Systems process entities matching dirty flags and subscribe to events:

```typescript
import { 
  BaseSystem, 
  DirtyFlag, 
  SystemFrequency, 
  Side, 
  SystemSide 
} from '@maldaris/graphcs';

@Side(SystemSide.SERVER)  // Run only on server
class PhysicsSystem extends BaseSystem {
  constructor() {
    super(
      'PhysicsSystem',
      0,                          // priority (lower = runs first)
      SystemFrequency.TICK,       // run every tick
      DirtyFlag.PHYSICS,          // interested dirty flags
      [CollisionEvent]            // subscribed event classes
    );
  }

  async execute(entity: Entity, dt: number, executor: OperationExecutor) {
    const physics = entity.getComponent(PhysicsComponent);
    if (!physics) return;

    // Queue immutable updates via executor
    executor.queueOperation(
      OperationFactory.updateComponent(
        entity.id,
        PositionComponent,
        (draft) => {
          draft.x += physics.velocityX * dt;
          draft.y += physics.velocityY * dt;
        },
        DirtyFlag.POSITION
      )
    );
  }

  async handleEvent(event: BaseEvent, executor: OperationExecutor) {
    if (event instanceof CollisionEvent) {
      // Handle collision
    }
  }
}
```

System execution sides:

- `SystemSide.SERVER` — Authoritative server-only
- `SystemSide.CLIENT` — Local effects, UI, rendering
- `SystemSide.BOTH` — Client prediction + server authority

### Operations & Executor

All state mutations go through `OperationFactory` and `OperationExecutor`:

```typescript
import { OperationFactory, DirtyFlag } from '@maldaris/graphcs';

// Update component (uses Immer for immutability)
const op = OperationFactory.updateComponent(
  entityId,
  PositionComponent,
  (draft) => { draft.x = 100; draft.y = 200; },
  DirtyFlag.POSITION
);
executor.queueOperation(op);

// Add component
executor.queueOperation(
  OperationFactory.addComponent(entityId, new HealthComponent(100))
);

// Create entity
executor.queueOperation(
  OperationFactory.createEntity(parentId, [new PositionComponent(0, 0)])
);

// Access projections from executor
const spatial = executor.getProjection(SpatialProjection);
const nearby = spatial?.getEntitiesAt(x, y);
```

### Dirty Flags

Bitflags track what changed on each entity:

```typescript
enum DirtyFlag {
  NONE        = 0,
  POSITION    = 1 << 0,
  PHYSICS     = 1 << 1,
  APPEARANCE  = 1 << 2,
  ATMOSPHERE  = 1 << 3,
  INTERACTION = 1 << 4,
  CONTENTS    = 1 << 5,
  METADATA    = 1 << 6,
  STRUCTURE   = 1 << 7,
  UI          = 1 << 8,
  
  // Combined
  RENDER      = POSITION | APPEARANCE,
  SIMULATION  = PHYSICS | ATMOSPHERE,
}
```

Components define their own `static dirtyFlag`. Systems only process entities with matching flags.

### Projections

Specialized indexes for efficient queries:

```typescript
import { SpatialProjection, ComponentIndex } from '@maldaris/graphcs';

// Spatial projection for position-based queries
const spatial = new SpatialProjection(PositionComponent, 50); // 50-unit cells
world.registerProjection(spatial);

// Query nearby entities
const nearby = spatial.getEntitiesAt(100, 200);

// Component index (built-in)
const players = world.componentIndex.getEntitiesWith(PlayerComponent);

// Access projections by class (type-safe)
const proj = world.getProjection(SpatialProjection);
```

## Network Layer

GraphCS includes a full multiplayer networking stack.

### Server (NetworkHost)

```typescript
import { 
  NetworkHost, 
  WebSocketServerTransport,
  ClientJoinEvent 
} from '@maldaris/graphcs';

const host = new NetworkHost({
  world,
  transport: new WebSocketServerTransport({ port: 8080 }),
  syncRate: 20,  // 20 updates per second
});

host.on(ClientJoinEvent, (event) => {
  console.log(`Player ${event.clientId} joined`);
});

await host.start();
```

### Client (NetworkClient)

```typescript
import { 
  NetworkClient, 
  ReplicatedWorld,
  WebSocketClientTransport,
  WorldStateEvent,
  OperationBatchEvent 
} from '@maldaris/graphcs';

const world = new ReplicatedWorld({ enableSystems: false });

const client = new NetworkClient({
  transport: new WebSocketClientTransport({ url: 'ws://localhost:8080' }),
});

client.on(WorldStateEvent, (event) => {
  world.applyWorldState(event.entities);
});

client.on(OperationBatchEvent, (event) => {
  world.applyOperations(event.operations);
});

await client.connect();
await client.join({ playerName: 'Alice' });
```

### Network Messages

Define custom messages with decorators:

```typescript
import { Message, MessageField } from '@maldaris/graphcs';

@Message()
class ChatMessage {
  @MessageField()
  sender: string;

  @MessageField()
  text: string;

  static Builder = class {
    _sender = '';
    _text = '';
    
    static create() { return new this(); }
    static fromData(data: any) {
      return this.create()
        .withSender(data.sender)
        .withText(data.text);
    }
    
    withSender(v: string) { this._sender = v; return this; }
    withText(v: string) { this._text = v; return this; }
    build() { /* ... */ }
  };
}
```

### Network Mutators

Expose component methods to clients:

```typescript
@Networked()
class InventoryComponent extends BaseComponent {
  items: string[] = [];

  @NetworkMutator()
  addItem(itemId: string): MutatorResult {
    if (this.items.length >= 10) {
      return { success: false, error: 'Inventory full' };
    }
    this.items.push(itemId);
    return { success: true };
  }
}
```

## Component Ownership

Fine-grained access control for multiplayer:

```typescript
import { 
  Networked, 
  WriteAuthority, 
  ReadVisibility,
  OwnershipPresets 
} from '@maldaris/graphcs';

@Networked({
  ownership: {
    write: WriteAuthority.CLIENT_OWNER,  // Only owner can modify
    read: ReadVisibility.ALL_CLIENTS     // Everyone can see
  }
})
class PlayerPositionComponent extends BaseComponent { }

// Or use presets
@Networked({ ownership: OwnershipPresets.SERVER_PRIVATE })
class AIStateComponent extends BaseComponent { }
```

Presets:

- `SERVER_AUTHORITATIVE` — Server controls, all see (default)
- `CLIENT_AUTHORITATIVE` — Client controls their own, all see
- `CLIENT_PRIVATE` — Client controls, only they see
- `SERVER_PRIVATE` — Server only, never synced
- `PUBLIC` — Anyone can modify, everyone sees

## Events

Type-safe event system using class references:

```typescript
import { GameEvent, Field, BaseEvent, EventRegistry } from '@maldaris/graphcs';

@GameEvent({ networkable: true })
class DamageEvent extends BaseEvent {
  @Field()
  targetId: string;

  @Field()
  amount: number;

  constructor(targetId: string, amount: number) {
    super();
    this.targetId = targetId;
    this.amount = amount;
  }

  static Builder = class { /* ... */ };
}

// Systems subscribe to event classes
class HealthSystem extends BaseSystem {
  constructor() {
    super('HealthSystem', 0, SystemFrequency.TICK, DirtyFlag.NONE, [DamageEvent]);
  }

  async handleEvent(event: BaseEvent, executor: OperationExecutor) {
    if (event instanceof DamageEvent) {
      // Type-safe event handling
    }
  }
}
```

## Entity Types & Factory

Define reusable entity templates:

```typescript
import { EntityType, EntityFactory } from '@maldaris/graphcs';

const PlayerType = new EntityType('Player')
  .withComponent(PositionComponent, b => b.withX(0).withY(0))
  .withComponent(HealthComponent, b => b.withMaxHealth(100))
  .withComponent(PlayerComponent, { inherit: false }); // Must be overridden

EntityTypeRegistry.register(PlayerType);

// Create instances with customization
const player = EntityFactory.create('Player', b => b
  .withId('player-123')
  .override(PositionComponent, b => b.withX(100).withY(200))
  .override(PlayerComponent, b => b.withClientId(clientId).withName(name))
);
```

## Persistence

SQLite-based map storage (optional dependency):

```typescript
// Import from separate entry point (avoids bundling sqlite in client)
import { MapLoader, MapDatabase, BetterSqliteDriver } from '@maldaris/graphcs/persistence';

const db = new MapDatabase(new BetterSqliteDriver('maps.db'));
const loader = new MapLoader(db);

// Save a map region
await loader.saveMap(world, 'station-alpha', bounds);

// Load into world
await loader.loadMap(world, 'station-alpha');
```

## Rendering

GraphCS defines a rendering protocol—components and commands that describe *what* to render. External packages implement *how* to render.

```typescript
import {
  RenderLayerComponent,
  SpriteLayerComponent,
  AnimationStateComponent,
  RenderCommandBuffer,
  RenderCommandFactory
} from '@maldaris/graphcs';

// Define render layers
@RenderLayer({ order: 100 })
class EntityLayer extends RenderLayer { }

// Add appearance to entities
entity.addComponent(
  RenderLayerComponent.Builder.create()
    .withLayer(EntityLayer)
    .build()
);

entity.addComponent(
  SpriteLayerComponent.Builder.create()
    .withAtlas(PlayerAtlas)
    .withState('idle')
    .build()
);

// Render systems produce commands
const cmd = RenderCommandFactory.drawSprite(entity.id, atlas, region, transform);
buffer.add(cmd);
```

## Input Mapping

Hotkey-based input with decorators:

```typescript
import { Hotkey, Keys, InputMappingRegistry } from '@maldaris/graphcs';

@GameEvent()
@Hotkey({ key: Keys.Space })
class JumpEvent extends BaseEvent {
  ...
}

// System receives typed events
class MovementSystem extends BaseSystem {
  constructor() {
    super('Movement', 0, SystemFrequency.TICK, DirtyFlag.NONE, [JumpEvent]);
  }
}
```

## API Summary

### Core Exports

| Export | Description |
|--------|-------------|
| `World` | Server-side world orchestrator |
| `ReplicatedWorld` | Client-side replicated world |
| `Entity` | Graph node with components |
| `BaseComponent` | Component base class |
| `BaseSystem` | System base class |
| `OperationFactory` | Create mutation operations |
| `OperationExecutor` | Execute operations safely |
| `DirtyFlag` | Change tracking flags |

### Serialization

| Export | Description |
|--------|-------------|
| `@Networked()` | Mark component for network sync |
| `@NetworkField()` | Mark property for serialization |
| `@NetworkMutator()` | Expose method to clients |
| `autoSerializeComponent()` | Serialize component instance |
| `autoDeserializeComponent()` | Deserialize component data |

### Network

| Export | Description |
|--------|-------------|
| `NetworkHost` | Server orchestrator |
| `NetworkClient` | Client orchestrator |
| `@Message()` | Define network message |
| `ClassEventEmitter` | Type-safe event emitter |
| `WebSocketServerTransport` | Server transport |
| `WebSocketClientTransport` | Client transport |

### Projections

| Export | Description |
|--------|-------------|
| `SpatialProjection` | Grid-based spatial index |
| `ComponentIndex` | Index by component type |
| `ContainerWalkProjection` | Hierarchical container traversal |

## License

MIT
