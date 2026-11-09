/**
 * Tests for render systems.
 */

import { expect } from 'chai';
import { BasicSpriteRenderSystem } from '../../src/render/systems/BasicSpriteRenderSystem';
import { CompositeRenderSystem } from '../../src/render/systems/CompositeRenderSystem';
import { RenderCommandBuffer } from '../../src/render/commands/RenderCommandBuffer';
import { RenderPhase } from '../../src/render/interfaces';
import { Entity } from '../../src/core/Entity';
import { World } from '../../src/core/World';
import { PositionComponent } from '../../src/components/Position';
import { SpriteLayerComponent, SpriteLayerBuilder, CompositeStructureComponent, AttachmentSlot } from '../../src/render/components';
import { SpriteAtlas, defineState, SpriteAtlasClass } from '../../src/render/atlas';
import { isDrawSpriteCommand } from '../../src/render/commands';
import { EntityId } from '../../src/utils/EntityId';

// Test fixtures
@SpriteAtlas({ assetPath: 'test/terrain.png' })
class TestTerrainAtlas {
  static readonly grass = defineState('grass', {
    frames: [{ region: { x: 0, y: 0, w: 32, h: 32 } }],
  });
}

@SpriteAtlas({ assetPath: 'test/character.png' })
class TestCharacterAtlas {
  static readonly idle = defineState('idle', {
    frames: [{ region: { x: 0, y: 0, w: 32, h: 32 } }],
    directions: 4,
  });
}

// Test sprite layer implementations
class TurfLayer extends SpriteLayerComponent {
  static Builder = class TurfLayerBuilder extends SpriteLayerBuilder<TurfLayer> {
    static override create(): TurfLayerBuilder {
      return new TurfLayerBuilder();
    }
    build(): TurfLayer {
      return new TurfLayer(...this._buildArgs());
    }
  };
}

class BodyLayer extends SpriteLayerComponent {
  static Builder = class BodyLayerBuilder extends SpriteLayerBuilder<BodyLayer> {
    static override create(): BodyLayerBuilder {
      return new BodyLayerBuilder();
    }
    build(): BodyLayer {
      return new BodyLayer(...this._buildArgs());
    }
  };
}

// Test attachment slots
const TestSlots: Record<string, AttachmentSlot> = {
  Body: { name: 'Body', defaultOffset: { x: 0, y: 0 }, zOrder: 0 },
  Hand: { name: 'Hand', defaultOffset: { x: 8, y: 4 }, zOrder: 15 },
};

describe('BasicSpriteRenderSystem', () => {
  describe('constructor', () => {
    it('should accept layer classes', () => {
      const system = new BasicSpriteRenderSystem([TurfLayer]);

      expect(system.id).to.equal('BasicSpriteRenderSystem');
      expect(system.phase).to.equal(RenderPhase.GATHER);
      expect(system.priority).to.equal(0);
      expect(system.targetComponents).to.include(TurfLayer);
      expect(system.targetComponents).to.include(PositionComponent);
    });

    it('should accept multiple layer classes', () => {
      const system = new BasicSpriteRenderSystem([TurfLayer, BodyLayer]);

      expect(system.targetComponents).to.include(TurfLayer);
      expect(system.targetComponents).to.include(BodyLayer);
    });
  });

  describe('gather', () => {
    it('should generate sprite command for matching entity', () => {
      const system = new BasicSpriteRenderSystem([TurfLayer]);
      const buffer = new RenderCommandBuffer();

      const turfLayer = TurfLayer.Builder.create()
        .withAtlas(TestTerrainAtlas as unknown as SpriteAtlasClass)
        .withState(TestTerrainAtlas.grass)
        .build();

      const position = PositionComponent.Builder.create()
        .withX(100)
        .withY(200)
        .build();

      const entity = Entity.Builder.create()
        .withId('turf-1' as EntityId)
        .withComponent(position)
        .withComponent(turfLayer)
        .build();

      system.gather(entity, buffer);

      const commands = [...buffer.commands()];
      expect(commands).to.have.length(1);
      expect(isDrawSpriteCommand(commands[0])).to.be.true;
    });

    it('should skip entities without position', () => {
      const system = new BasicSpriteRenderSystem([TurfLayer]);
      const buffer = new RenderCommandBuffer();

      const turfLayer = TurfLayer.Builder.create()
        .withAtlas(TestTerrainAtlas as unknown as SpriteAtlasClass)
        .withState(TestTerrainAtlas.grass)
        .build();

      const entity = Entity.Builder.create()
        .withId('turf-1' as EntityId)
        .withComponent(turfLayer)
        .build();

      system.gather(entity, buffer);

      expect(buffer.commandCount).to.equal(0);
    });

    it('should skip entities without matching layer', () => {
      const system = new BasicSpriteRenderSystem([TurfLayer]);
      const buffer = new RenderCommandBuffer();

      const position = PositionComponent.Builder.create()
        .withX(100)
        .withY(200)
        .build();

      const entity = Entity.Builder.create()
        .withId('empty-1' as EntityId)
        .withComponent(position)
        .build();

      system.gather(entity, buffer);

      expect(buffer.commandCount).to.equal(0);
    });

    it('should skip entities with CompositeStructureComponent', () => {
      const system = new BasicSpriteRenderSystem([BodyLayer]);
      const buffer = new RenderCommandBuffer();

      const bodyLayer = BodyLayer.Builder.create()
        .withAtlas(TestCharacterAtlas as unknown as SpriteAtlasClass)
        .withState(TestCharacterAtlas.idle)
        .build();

      const position = PositionComponent.Builder.create()
        .withX(100)
        .withY(200)
        .build();

      const composite = CompositeStructureComponent.Builder.create()
        .withAttachment(TestSlots.Body, bodyLayer)
        .build();

      const entity = Entity.Builder.create()
        .withId('player-1' as EntityId)
        .withComponent(position)
        .withComponent(bodyLayer)
        .withComponent(composite)
        .build();

      system.gather(entity, buffer);

      // Should be skipped because entity has CompositeStructureComponent
      expect(buffer.commandCount).to.equal(0);
    });

    it('should skip disabled layers', () => {
      const system = new BasicSpriteRenderSystem([TurfLayer]);
      const buffer = new RenderCommandBuffer();

      const turfLayer = TurfLayer.Builder.create()
        .withAtlas(TestTerrainAtlas as unknown as SpriteAtlasClass)
        .withState(TestTerrainAtlas.grass)
        .withEnabled(false)
        .build();

      const position = PositionComponent.Builder.create()
        .withX(100)
        .withY(200)
        .build();

      const entity = Entity.Builder.create()
        .withId('turf-1' as EntityId)
        .withComponent(position)
        .withComponent(turfLayer)
        .build();

      system.gather(entity, buffer);

      expect(buffer.commandCount).to.equal(0);
    });
  });
});

describe('CompositeRenderSystem', () => {
  describe('properties', () => {
    it('should have correct properties', () => {
      const system = new CompositeRenderSystem();

      expect(system.id).to.equal('CompositeRenderSystem');
      expect(system.phase).to.equal(RenderPhase.GATHER);
      expect(system.priority).to.equal(10); // After basic sprites
      expect(system.targetComponents).to.include(CompositeStructureComponent);
      expect(system.targetComponents).to.include(PositionComponent);
    });
  });

  describe('gather', () => {
    it('should skip entities without CompositeStructureComponent', () => {
      const system = new CompositeRenderSystem();
      const buffer = new RenderCommandBuffer();

      const position = PositionComponent.Builder.create()
        .withX(100)
        .withY(200)
        .build();

      const entity = Entity.Builder.create()
        .withId('simple-1' as EntityId)
        .withComponent(position)
        .build();

      system.gather(entity, buffer);

      expect(buffer.commandCount).to.equal(0);
    });

    it('should generate commands for composite entities with layers', () => {
      const system = new CompositeRenderSystem();
      const buffer = new RenderCommandBuffer();

      const bodyLayer = BodyLayer.Builder.create()
        .withAtlas(TestCharacterAtlas as unknown as SpriteAtlasClass)
        .withState(TestCharacterAtlas.idle)
        .build();

      const position = PositionComponent.Builder.create()
        .withX(100)
        .withY(200)
        .build();

      const composite = CompositeStructureComponent.Builder.create()
        .withAttachment(TestSlots.Body, bodyLayer)
        .build();

      const entity = Entity.Builder.create()
        .withId('player-1' as EntityId)
        .withComponent(position)
        .withComponent(bodyLayer)
        .withComponent(composite)
        .build();

      system.gather(entity, buffer);

      // Should generate commands for the body layer + attachment
      expect(buffer.commandCount).to.be.greaterThan(0);
    });

    it('should include scopeId on attachment layer commands', () => {
      const system = new CompositeRenderSystem();
      const buffer = new RenderCommandBuffer();
      const world = new World();
      const mapScope = world.createScopeEntity(world.getRootScope());

      const handLayer = BodyLayer.Builder.create()
        .withAtlas(TestCharacterAtlas as unknown as SpriteAtlasClass)
        .withState(TestCharacterAtlas.idle)
        .build();

      const position = PositionComponent.Builder.create()
        .withX(100)
        .withY(200)
        .build();

      const composite = CompositeStructureComponent.Builder.create()
        .withAttachment(TestSlots.Hand, handLayer)
        .build();

      const entity = Entity.Builder.create()
        .withId('player-1' as EntityId)
        .withComponent(position)
        .withComponent(composite)
        .build();

      mapScope.addChild(entity);
      system.gather(entity, buffer);

      const spriteCommands = [...buffer.commands()].filter(isDrawSpriteCommand);
      expect(spriteCommands.length).to.be.greaterThan(0);
      for (const cmd of spriteCommands) {
        expect(cmd.scopeId).to.equal(mapScope.id);
      }
    });
  });
});

