/**
 * Tests for render interfaces.
 */

import { expect } from 'chai';
import { IRenderer, RenderPhase, IRenderBackend } from '../../src/render/interfaces';
import { RenderCommand, RenderCommandFactory } from '../../src/render/commands';
import { RenderCommandBuffer } from '../../src/render/commands/RenderCommandBuffer';
import { Entity } from '../../src/core/Entity';
import { ComponentClass } from '../../src/core/Component';
import { EntityLayer } from '../../src/render/layers';
import { SpriteAtlas, defineState, SpriteAtlasClass } from '../../src/render/atlas';
import { BlendMode, SpriteDirection, DEFAULT_TRANSFORM_2D } from '../../src/render/types';
import { EntityId } from '../../src/utils/EntityId';

// Test fixtures
@SpriteAtlas({ assetPath: 'test.png' })
class TestAtlas {
  static readonly idle = defineState('idle', {
    frames: [{ region: { x: 0, y: 0, w: 32, h: 32 } }],
  });
}

describe('RenderPhase', () => {
  it('should have phases in correct order', () => {
    expect(RenderPhase.GATHER).to.equal(0);
    expect(RenderPhase.COMPOSITE).to.equal(1);
    expect(RenderPhase.POST_PROCESS).to.equal(2);
    expect(RenderPhase.UI).to.equal(3);
  });

  it('should allow comparison for ordering', () => {
    expect(RenderPhase.GATHER).to.be.lessThan(RenderPhase.COMPOSITE);
    expect(RenderPhase.COMPOSITE).to.be.lessThan(RenderPhase.POST_PROCESS);
    expect(RenderPhase.POST_PROCESS).to.be.lessThan(RenderPhase.UI);
  });
});

describe('IRenderer interface', () => {
  // Example implementation
  class TestRenderer implements IRenderer {
    readonly id = 'test-renderer';
    readonly phase = RenderPhase.GATHER;
    readonly priority = 0;
    readonly targetComponents: ComponentClass[] = [];

    gatheredEntities: Entity[] = [];
    beginFrameCalled = false;
    endFrameCalled = false;

    beginFrame(commands: RenderCommandBuffer): void {
      this.beginFrameCalled = true;
    }

    gather(entity: Entity, commands: RenderCommandBuffer): void {
      this.gatheredEntities.push(entity);
    }

    endFrame(commands: RenderCommandBuffer): void {
      this.endFrameCalled = true;
    }
  }

  it('should implement all required properties', () => {
    const renderer = new TestRenderer();

    expect(renderer.id).to.equal('test-renderer');
    expect(renderer.phase).to.equal(RenderPhase.GATHER);
    expect(renderer.priority).to.equal(0);
    expect(renderer.targetComponents).to.be.an('array');
  });

  it('should implement gather method', () => {
    const renderer = new TestRenderer();
    const buffer = new RenderCommandBuffer();
    const entity = Entity.Builder.create().withId('test-entity' as EntityId).build();

    renderer.gather(entity, buffer);

    expect(renderer.gatheredEntities).to.include(entity);
  });

  it('should support optional lifecycle methods', () => {
    const renderer = new TestRenderer();
    const buffer = new RenderCommandBuffer();

    renderer.beginFrame?.(buffer);
    renderer.endFrame?.(buffer);

    expect(renderer.beginFrameCalled).to.be.true;
    expect(renderer.endFrameCalled).to.be.true;
  });
});

describe('IRenderBackend interface', () => {
  // Example implementation
  class TestBackend implements IRenderBackend {
    executedCommands: RenderCommand[] = [];
    initialized = false;
    frameCount = 0;
    disposed = false;

    async initialize(): Promise<void> {
      this.initialized = true;
    }

    beginFrame(): void {
      this.frameCount++;
    }

    execute(command: RenderCommand): void {
      this.executedCommands.push(command);
    }

    endFrame(): void {
      // Frame complete
    }

    dispose(): void {
      this.disposed = true;
    }
  }

  it('should implement execute method', () => {
    const backend = new TestBackend();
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

    backend.execute(cmd);

    expect(backend.executedCommands).to.have.length(1);
    expect(backend.executedCommands[0]).to.equal(cmd);
  });

  it('should support optional lifecycle methods', async () => {
    const backend = new TestBackend();

    await backend.initialize?.();
    backend.beginFrame?.();
    backend.endFrame?.();
    backend.dispose?.();

    expect(backend.initialized).to.be.true;
    expect(backend.frameCount).to.equal(1);
    expect(backend.disposed).to.be.true;
  });
});

