/**
 * Tests for render commands and command buffer.
 */

import { expect } from 'chai';
import {
  DrawSpriteCommand,
  DrawCompositeCommand,
  DrawUVMappedCommand,
  RenderUICommand,
  isDrawSpriteCommand,
  isDrawCompositeCommand,
  isDrawUVMappedCommand,
  isRenderUICommand,
  RenderCommandFactory,
} from '../../src/render/commands/RenderCommand';
import { RenderCommandBuffer } from '../../src/render/commands/RenderCommandBuffer';
import { EntityLayer, EffectsLayer, UIWorldLayer, BackgroundLayer } from '../../src/render/layers';
import { BlendMode, SpriteDirection, DEFAULT_TRANSFORM_2D } from '../../src/render/types';
import { SpriteAtlas, defineState, SpriteAtlasClass } from '../../src/render/atlas';
import {
  SpriteLayerComponent,
  SpriteLayerBuilder,
  SpriteLayerClass,
} from '../../src/render/components';
import { EntityId } from '../../src/utils/EntityId';

// Test fixtures
@SpriteAtlas({ assetPath: 'test.png' })
class TestAtlas {
  static readonly idle = defineState('idle', {
    frames: [{ region: { x: 0, y: 0, w: 32, h: 32 } }],
  });
}

@SpriteAtlas({ assetPath: 'map.png' })
class TestMapAtlas {}

@SpriteAtlas({ assetPath: 'lookup.png' })
class TestLookupAtlas {}

class TestLayer extends SpriteLayerComponent {
  static Builder = class TestLayerBuilder extends SpriteLayerBuilder<TestLayer> {
    static override create(): TestLayerBuilder {
      return new TestLayerBuilder();
    }
    build(): TestLayer {
      return new TestLayer(...this._buildArgs());
    }
  };
}

describe('RenderCommand Type Guards', () => {
  const spriteCmd: DrawSpriteCommand = {
    kind: 'sprite',
    entityId: 'e1' as EntityId,
    renderLayer: EntityLayer,
    zIndex: 0,
    atlas: TestAtlas as unknown as SpriteAtlasClass,
    state: TestAtlas.idle,
    frameIndex: 0,
    direction: SpriteDirection.SOUTH,
    transform: DEFAULT_TRANSFORM_2D,
    blendMode: BlendMode.NORMAL,
    opacity: 1,
  };

  const compositeCmd: DrawCompositeCommand = {
    kind: 'composite',
    entityId: 'e2' as EntityId,
    renderLayer: EntityLayer,
    zIndex: 0,
    layers: [],
    worldTransform: DEFAULT_TRANSFORM_2D,
  };

  const uvMappedCmd: DrawUVMappedCommand = {
    kind: 'uv-mapped',
    entityId: 'e3' as EntityId,
    renderLayer: EntityLayer,
    zIndex: 0,
    uvAtlas: TestAtlas as unknown as SpriteAtlasClass,
    uvState: TestAtlas.idle,
    uvFrameIndex: 0,
    uvDirection: SpriteDirection.SOUTH,
    mapAtlas: TestMapAtlas as unknown as SpriteAtlasClass,
    lookupAtlas: TestLookupAtlas as unknown as SpriteAtlasClass,
    transform: DEFAULT_TRANSFORM_2D,
  };

  const uiCmd: RenderUICommand = {
    kind: 'ui',
    entityId: 'e4' as EntityId,
    renderLayer: UIWorldLayer,
    zIndex: 0,
    componentId: 'Nameplate',
    props: { name: 'Player' },
    anchor: { type: 'world', followEntity: true },
    offset: { x: 0, y: -16 },
  };

  describe('isDrawSpriteCommand', () => {
    it('should return true for sprite commands', () => {
      expect(isDrawSpriteCommand(spriteCmd)).to.be.true;
    });

    it('should return false for other commands', () => {
      expect(isDrawSpriteCommand(compositeCmd)).to.be.false;
      expect(isDrawSpriteCommand(uvMappedCmd)).to.be.false;
      expect(isDrawSpriteCommand(uiCmd)).to.be.false;
    });
  });

  describe('isDrawCompositeCommand', () => {
    it('should return true for composite commands', () => {
      expect(isDrawCompositeCommand(compositeCmd)).to.be.true;
    });

    it('should return false for other commands', () => {
      expect(isDrawCompositeCommand(spriteCmd)).to.be.false;
      expect(isDrawCompositeCommand(uvMappedCmd)).to.be.false;
      expect(isDrawCompositeCommand(uiCmd)).to.be.false;
    });
  });

  describe('isDrawUVMappedCommand', () => {
    it('should return true for UV-mapped commands', () => {
      expect(isDrawUVMappedCommand(uvMappedCmd)).to.be.true;
    });

    it('should return false for other commands', () => {
      expect(isDrawUVMappedCommand(spriteCmd)).to.be.false;
      expect(isDrawUVMappedCommand(compositeCmd)).to.be.false;
      expect(isDrawUVMappedCommand(uiCmd)).to.be.false;
    });
  });

  describe('isRenderUICommand', () => {
    it('should return true for UI commands', () => {
      expect(isRenderUICommand(uiCmd)).to.be.true;
    });

    it('should return false for other commands', () => {
      expect(isRenderUICommand(spriteCmd)).to.be.false;
      expect(isRenderUICommand(compositeCmd)).to.be.false;
      expect(isRenderUICommand(uvMappedCmd)).to.be.false;
    });
  });
});

describe('RenderCommandFactory', () => {
  describe('sprite', () => {
    it('should create sprite command', () => {
      const cmd = RenderCommandFactory.sprite(
        'entity-1' as EntityId,
        EntityLayer,
        10,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      expect(cmd.kind).to.equal('sprite');
      expect(cmd.entityId).to.equal('entity-1');
      expect(cmd.renderLayer).to.equal(EntityLayer);
      expect(cmd.zIndex).to.equal(10);
      expect(cmd.atlas).to.equal(TestAtlas);
      expect(cmd.opacity).to.equal(1.0);
    });

    it('should include optional tint', () => {
      const tint = { r: 1, g: 0, b: 0, a: 0.5 };
      const cmd = RenderCommandFactory.sprite(
        'entity-1' as EntityId,
        EntityLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
        tint,
      );

      expect(cmd.tint).to.deep.equal(tint);
    });
  });

  describe('composite', () => {
    it('should create composite command', () => {
      const layers = [
        RenderCommandFactory.spriteLayer(
          TestLayer as SpriteLayerClass,
          TestAtlas as unknown as SpriteAtlasClass,
          TestAtlas.idle,
          0,
          SpriteDirection.SOUTH,
          DEFAULT_TRANSFORM_2D,
          BlendMode.NORMAL,
          1.0,
        ),
      ];

      const cmd = RenderCommandFactory.composite(
        'entity-1' as EntityId,
        EntityLayer,
        0,
        layers,
        DEFAULT_TRANSFORM_2D,
      );

      expect(cmd.kind).to.equal('composite');
      expect(cmd.layers).to.have.length(1);
      expect(cmd.layers[0].layerClass).to.equal(TestLayer);
    });
  });

  describe('uvMapped', () => {
    it('should create UV-mapped command', () => {
      const cmd = RenderCommandFactory.uvMapped(
        'entity-1' as EntityId,
        EntityLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        TestMapAtlas as unknown as SpriteAtlasClass,
        TestLookupAtlas as unknown as SpriteAtlasClass,
        DEFAULT_TRANSFORM_2D,
      );

      expect(cmd.kind).to.equal('uv-mapped');
      expect(cmd.uvAtlas).to.equal(TestAtlas);
      expect(cmd.mapAtlas).to.equal(TestMapAtlas);
      expect(cmd.lookupAtlas).to.equal(TestLookupAtlas);
    });
  });

  describe('ui', () => {
    it('should create UI command', () => {
      const cmd = RenderCommandFactory.ui(
        'entity-1' as EntityId,
        UIWorldLayer,
        100,
        'HealthBar',
        { health: 75, maxHealth: 100 },
        { type: 'world', followEntity: true },
        { x: 0, y: -20 },
      );

      expect(cmd.kind).to.equal('ui');
      expect(cmd.componentId).to.equal('HealthBar');
      expect(cmd.props).to.deep.equal({ health: 75, maxHealth: 100 });
      expect(cmd.anchor.type).to.equal('world');
      expect(cmd.offset.y).to.equal(-20);
    });
  });

  describe('spriteLayer', () => {
    it('should create sprite layer data', () => {
      const layer = RenderCommandFactory.spriteLayer(
        TestLayer as SpriteLayerClass,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        2,
        SpriteDirection.NORTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.MULTIPLY,
        0.8,
      );

      expect(layer.layerClass).to.equal(TestLayer);
      expect(layer.atlas).to.equal(TestAtlas);
      expect(layer.frameIndex).to.equal(2);
      expect(layer.direction).to.equal(SpriteDirection.NORTH);
      expect(layer.blendMode).to.equal(BlendMode.MULTIPLY);
      expect(layer.opacity).to.equal(0.8);
    });
  });
});

describe('RenderCommandBuffer', () => {
  let buffer: RenderCommandBuffer;

  beforeEach(() => {
    buffer = new RenderCommandBuffer();
  });

  describe('setEntityCommands', () => {
    it('should add commands for entity', () => {
      const cmd = RenderCommandFactory.sprite(
        'e1' as EntityId,
        EntityLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      buffer.setEntityCommands('e1' as EntityId, [cmd]);

      expect(buffer.hasEntityCommands('e1' as EntityId)).to.be.true;
      expect(buffer.getEntityCommandCount('e1' as EntityId)).to.equal(1);
    });

    it('should replace existing commands', () => {
      const cmd1 = RenderCommandFactory.sprite(
        'e1' as EntityId,
        EntityLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      const cmd2 = RenderCommandFactory.sprite(
        'e1' as EntityId,
        EffectsLayer,
        10,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        1,
        SpriteDirection.NORTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.ADD,
        0.5,
      );

      buffer.setEntityCommands('e1' as EntityId, [cmd1]);
      buffer.setEntityCommands('e1' as EntityId, [cmd2]);

      expect(buffer.commandCount).to.equal(1);

      const commands = [...buffer.commands()];
      expect(commands).to.have.length(1);
      expect((commands[0] as DrawSpriteCommand).frameIndex).to.equal(1);
    });
  });

  describe('clearEntityCommands', () => {
    it('should remove commands for entity', () => {
      const cmd = RenderCommandFactory.sprite(
        'e1' as EntityId,
        EntityLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      buffer.setEntityCommands('e1' as EntityId, [cmd]);
      buffer.clearEntityCommands('e1' as EntityId);

      expect(buffer.hasEntityCommands('e1' as EntityId)).to.be.false;
      expect(buffer.commandCount).to.equal(0);
    });

    it('should not affect other entities', () => {
      const cmd1 = RenderCommandFactory.sprite(
        'e1' as EntityId,
        EntityLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      const cmd2 = RenderCommandFactory.sprite(
        'e2' as EntityId,
        EntityLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      buffer.setEntityCommands('e1' as EntityId, [cmd1]);
      buffer.setEntityCommands('e2' as EntityId, [cmd2]);
      buffer.clearEntityCommands('e1' as EntityId);

      expect(buffer.hasEntityCommands('e1' as EntityId)).to.be.false;
      expect(buffer.hasEntityCommands('e2' as EntityId)).to.be.true;
      expect(buffer.commandCount).to.equal(1);
    });
  });

  describe('commands iterator', () => {
    it('should iterate commands in layer order', () => {
      const bgCmd = RenderCommandFactory.sprite(
        'e1' as EntityId,
        BackgroundLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      const entityCmd = RenderCommandFactory.sprite(
        'e2' as EntityId,
        EntityLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      const effectsCmd = RenderCommandFactory.sprite(
        'e3' as EntityId,
        EffectsLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      // Add in random order
      buffer.setEntityCommands('e2' as EntityId, [entityCmd]);
      buffer.setEntityCommands('e3' as EntityId, [effectsCmd]);
      buffer.setEntityCommands('e1' as EntityId, [bgCmd]);

      const commands = [...buffer.commands()];
      expect(commands).to.have.length(3);

      // Should be sorted by layer order
      expect(commands[0].renderLayer).to.equal(BackgroundLayer);
      expect(commands[1].renderLayer).to.equal(EntityLayer);
      expect(commands[2].renderLayer).to.equal(EffectsLayer);
    });

    it('should iterate commands in zIndex order within layer', () => {
      const cmd1 = RenderCommandFactory.sprite(
        'e1' as EntityId,
        EntityLayer,
        50,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      const cmd2 = RenderCommandFactory.sprite(
        'e2' as EntityId,
        EntityLayer,
        10,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      const cmd3 = RenderCommandFactory.sprite(
        'e3' as EntityId,
        EntityLayer,
        30,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      buffer.setEntityCommands('e1' as EntityId, [cmd1]);
      buffer.setEntityCommands('e2' as EntityId, [cmd2]);
      buffer.setEntityCommands('e3' as EntityId, [cmd3]);

      const commands = [...buffer.commands()];
      expect(commands).to.have.length(3);
      expect(commands[0].zIndex).to.equal(10);
      expect(commands[1].zIndex).to.equal(30);
      expect(commands[2].zIndex).to.equal(50);
    });
  });

  describe('commandsForLayer', () => {
    it('should iterate only commands for specific layer', () => {
      const bgCmd = RenderCommandFactory.sprite(
        'e1' as EntityId,
        BackgroundLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      const entityCmd = RenderCommandFactory.sprite(
        'e2' as EntityId,
        EntityLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      buffer.setEntityCommands('e1' as EntityId, [bgCmd]);
      buffer.setEntityCommands('e2' as EntityId, [entityCmd]);

      const entityCommands = [...buffer.commandsForLayer(EntityLayer)];
      expect(entityCommands).to.have.length(1);
      expect(entityCommands[0].entityId).to.equal('e2');
    });
  });

  describe('clear', () => {
    it('should remove all commands', () => {
      const cmd = RenderCommandFactory.sprite(
        'e1' as EntityId,
        EntityLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      buffer.setEntityCommands('e1' as EntityId, [cmd]);
      buffer.clear();

      expect(buffer.commandCount).to.equal(0);
      expect(buffer.entityCount).to.equal(0);
    });
  });

  describe('stats', () => {
    it('should track command count', () => {
      expect(buffer.commandCount).to.equal(0);

      const cmd1 = RenderCommandFactory.sprite(
        'e1' as EntityId,
        EntityLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      const cmd2 = RenderCommandFactory.sprite(
        'e1' as EntityId,
        EffectsLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      buffer.setEntityCommands('e1' as EntityId, [cmd1, cmd2]);
      expect(buffer.commandCount).to.equal(2);
    });

    it('should track entity count', () => {
      expect(buffer.entityCount).to.equal(0);

      const cmd1 = RenderCommandFactory.sprite(
        'e1' as EntityId,
        EntityLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      const cmd2 = RenderCommandFactory.sprite(
        'e2' as EntityId,
        EntityLayer,
        0,
        TestAtlas as unknown as SpriteAtlasClass,
        TestAtlas.idle,
        0,
        SpriteDirection.SOUTH,
        DEFAULT_TRANSFORM_2D,
        BlendMode.NORMAL,
        1.0,
      );

      buffer.setEntityCommands('e1' as EntityId, [cmd1]);
      buffer.setEntityCommands('e2' as EntityId, [cmd2]);
      expect(buffer.entityCount).to.equal(2);
    });
  });
});

