import { Entity } from '@src/core/Entity';
import { EntityId } from '@src/utils/EntityId';

/**
 * Base class for Room entities for testing purposes
 */
export class RoomEntity extends Entity {
  constructor(id?: EntityId, parent?: Entity) {
    super(id, parent, ['entity', 'room']);
  }
}

/**
 * Base class for Tile entities for testing purposes
 */
export class TileEntity extends Entity {
  constructor(id?: EntityId, parent?: Entity) {
    super(id, parent, ['entity', 'tile']);
  }
}

/**
 * Base class for Item entities for testing purposes
 */
export class ItemEntity extends Entity {
  constructor(id?: EntityId, parent?: Entity) {
    super(id, parent, ['entity', 'item']);
  }
}

/**
 * Base class for Character entities for testing purposes
 */
export class CharacterEntity extends Entity {
  constructor(id?: EntityId, parent?: Entity) {
    super(id, parent, ['entity', 'character']);
  }
}

/**
 * Base class for Player entities for testing purposes
 */
export class PlayerEntity extends CharacterEntity {
  constructor(id?: EntityId, parent?: Entity) {
    // Note: type hierarchy is automatically constructed from the inheritance chain
    super(id, parent);
    // Add the 'player' type to the hierarchy
    this._typeHierarchy.push('player');
  }
}

/**
 * A more complex entity that extends multiple levels for testing type hierarchy
 */
export class SpecializedPlayerEntity extends PlayerEntity {
  constructor(id?: EntityId, parent?: Entity) {
    super(id, parent);
    // Add the specialized type to the hierarchy
    this._typeHierarchy.push('specialized');
  }
}

/**
 * Example entity that demonstrates the Foo > Bar > Baz hierarchy
 */
export class BazEntity extends Entity {
  constructor(id?: EntityId, parent?: Entity) {
    super(id, parent, ['baz']);
  }
}

/**
 * Example entity that demonstrates the Foo > Bar > Baz hierarchy
 */
export class BarEntity extends BazEntity {
  constructor(id?: EntityId, parent?: Entity) {
    super(id, parent);
    this._typeHierarchy.push('bar');
  }
}

/**
 * Example entity that demonstrates the Foo > Bar > Baz hierarchy
 */
export class FooEntity extends BarEntity {
  constructor(id?: EntityId, parent?: Entity) {
    super(id, parent);
    this._typeHierarchy.push('foo');
  }
} 