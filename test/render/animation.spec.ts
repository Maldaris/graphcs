/**
 * Tests for animation system.
 */

import { expect } from 'chai';
import {
  AnimationSampler,
  AnimationChannel,
  AnimationClip,
  FrameTag,
  InterpolationMode,
  AnimatableProperty,
} from '../../src/render/animation';
import {
  SpriteLayerComponent,
  SpriteLayerBuilder,
  SpriteLayerClass,
} from '../../src/render/components';
import { SpriteAtlas, defineState } from '../../src/render/atlas';

// Test fixtures
@SpriteAtlas({ assetPath: 'test.png' })
// eslint-disable-next-line @typescript-eslint/no-unused-vars
class TestAtlas {
  static readonly idle = defineState('idle', {
    frames: [{ region: { x: 0, y: 0, w: 32, h: 32 } }],
  });
}

class TestBodyLayer extends SpriteLayerComponent {
  static Builder = class TestBodyLayerBuilder extends SpriteLayerBuilder<TestBodyLayer> {
    static override create(): TestBodyLayerBuilder {
      return new TestBodyLayerBuilder();
    }
    build(): TestBodyLayer {
      return new TestBodyLayer(...this._buildArgs());
    }
  };
}

class TestHairLayer extends SpriteLayerComponent {
  static Builder = class TestHairLayerBuilder extends SpriteLayerBuilder<TestHairLayer> {
    static override create(): TestHairLayerBuilder {
      return new TestHairLayerBuilder();
    }
    build(): TestHairLayer {
      return new TestHairLayer(...this._buildArgs());
    }
  };
}

describe('AnimationSampler', () => {
  describe('Builder', () => {
    it('should build from data', () => {
      const sampler = AnimationSampler.Builder.fromData({
        id: 'from-data-sampler',
        interpolation: InterpolationMode.LINEAR,
        input: [0, 1, 2],
        output: [10, 20, 30],
      }).build();

      expect(sampler.id).to.equal('from-data-sampler');
      expect(sampler.interpolation).to.equal(InterpolationMode.LINEAR);
      expect(sampler.input).to.deep.equal([0, 1, 2]);
      expect(sampler.output).to.deep.equal([10, 20, 30]);
    });

    it('should default to STEP interpolation in fromData', () => {
      const sampler = AnimationSampler.Builder.fromData({
        id: 'default-interp',
        input: [0],
        output: [0],
      }).build();

      expect(sampler.interpolation).to.equal(InterpolationMode.STEP);
    });

    it('should build with keyframes', () => {
      const sampler = AnimationSampler.Builder.create()
        .withId('test-sampler')
        .withInterpolation(InterpolationMode.STEP)
        .withKeyframes([0, 1, 2, 3], [0, 1, 2, 3])
        .build();

      expect(sampler.id).to.equal('test-sampler');
      expect(sampler.interpolation).to.equal(InterpolationMode.STEP);
      expect(sampler.input).to.have.length(4);
      expect(sampler.output).to.have.length(4);
    });

    it('should build with sequential frames', () => {
      const sampler = AnimationSampler.Builder.create()
        .withId('seq-sampler')
        .withSequentialFrames(8)
        .build();

      expect(sampler.input).to.deep.equal([0, 1, 2, 3, 4, 5, 6, 7]);
      expect(sampler.output).to.deep.equal([0, 1, 2, 3, 4, 5, 6, 7]);
    });

    it('should build with sequential frames and start offset', () => {
      const sampler = AnimationSampler.Builder.create()
        .withId('seq-offset')
        .withSequentialFrames(4, 10)
        .build();

      expect(sampler.input).to.deep.equal([0, 1, 2, 3]);
      expect(sampler.output).to.deep.equal([10, 11, 12, 13]);
    });

    it('should freeze input/output arrays', () => {
      const sampler = AnimationSampler.Builder.create()
        .withId('frozen')
        .withKeyframes([0, 1], [0, 1])
        .build();

      expect(Object.isFrozen(sampler.input)).to.be.true;
      expect(Object.isFrozen(sampler.output)).to.be.true;
    });
  });

  describe('sample', () => {
    describe('STEP interpolation', () => {
      const sampler = AnimationSampler.Builder.create()
        .withId('step')
        .withInterpolation(InterpolationMode.STEP)
        .withKeyframes([0, 1, 2, 3], [10, 20, 30, 40])
        .build();

      it('should return value at exact keyframe', () => {
        expect(sampler.sample(0)).to.equal(10);
        expect(sampler.sample(1)).to.equal(20);
        expect(sampler.sample(2)).to.equal(30);
        expect(sampler.sample(3)).to.equal(40);
      });

      it('should hold previous value between keyframes', () => {
        expect(sampler.sample(0.5)).to.equal(10);
        expect(sampler.sample(1.9)).to.equal(20);
        expect(sampler.sample(2.1)).to.equal(30);
      });

      it('should return last value beyond range', () => {
        expect(sampler.sample(10)).to.equal(40);
      });
    });

    describe('LINEAR interpolation', () => {
      const sampler = AnimationSampler.Builder.create()
        .withId('linear')
        .withInterpolation(InterpolationMode.LINEAR)
        .withKeyframes([0, 2, 4], [0, 10, 0])
        .build();

      it('should return value at exact keyframe', () => {
        expect(sampler.sample(0)).to.equal(0);
        expect(sampler.sample(2)).to.equal(10);
        expect(sampler.sample(4)).to.equal(0);
      });

      it('should interpolate between keyframes', () => {
        expect(sampler.sample(1)).to.equal(5); // Halfway between 0 and 10
        expect(sampler.sample(3)).to.equal(5); // Halfway between 10 and 0
      });

      it('should interpolate at arbitrary points', () => {
        expect(sampler.sample(0.5)).to.equal(2.5);
        expect(sampler.sample(1.5)).to.equal(7.5);
      });
    });

    describe('edge cases', () => {
      it('should return 0 for empty sampler', () => {
        const empty = AnimationSampler.Builder.create()
          .withId('empty')
          .withKeyframes([], [])
          .build();

        expect(empty.sample(0)).to.equal(0);
        expect(empty.sample(100)).to.equal(0);
      });

      it('should return single value for single keyframe', () => {
        const single = AnimationSampler.Builder.create()
          .withId('single')
          .withKeyframes([0], [42])
          .build();

        expect(single.sample(0)).to.equal(42);
        expect(single.sample(100)).to.equal(42);
      });
    });
  });
});

describe('AnimationChannel', () => {
  describe('Builder', () => {
    it('should build from data', () => {
      const channel = AnimationChannel.Builder.fromData({
        samplerId: 'my-sampler',
        targetLayerClass: TestBodyLayer as SpriteLayerClass,
        property: AnimatableProperty.OFFSET_Y,
      }).build();

      expect(channel.samplerId).to.equal('my-sampler');
      expect(channel.targetLayerClass).to.equal(TestBodyLayer);
      expect(channel.property).to.equal(AnimatableProperty.OFFSET_Y);
    });

    it('should build with target layer class', () => {
      const channel = AnimationChannel.Builder.create()
        .withSampler('body-frames')
        .withTarget(TestBodyLayer as SpriteLayerClass, AnimatableProperty.FRAME_INDEX)
        .build();

      expect(channel.samplerId).to.equal('body-frames');
      expect(channel.targetLayerClass).to.equal(TestBodyLayer);
      expect(channel.property).to.equal(AnimatableProperty.FRAME_INDEX);
    });

    it('should support different animatable properties', () => {
      const properties = [
        AnimatableProperty.FRAME_INDEX,
        AnimatableProperty.ROTATION,
        AnimatableProperty.OFFSET_X,
        AnimatableProperty.OFFSET_Y,
        AnimatableProperty.SCALE_X,
        AnimatableProperty.SCALE_Y,
        AnimatableProperty.OPACITY,
        AnimatableProperty.VISIBLE,
      ];

      for (const prop of properties) {
        const channel = AnimationChannel.Builder.create()
          .withSampler('test')
          .withTarget(TestBodyLayer as SpriteLayerClass, prop)
          .build();

        expect(channel.property).to.equal(prop);
      }
    });
  });
});

describe('FrameTag', () => {
  describe('Builder', () => {
    it('should build from data', () => {
      const tag = FrameTag.Builder.fromData({
        name: 'from-data-tag',
        frames: [1, 3, 5],
      }).build();

      expect(tag.name).to.equal('from-data-tag');
      expect(tag.frames).to.deep.equal([1, 3, 5]);
    });

    it('should build with name and frames', () => {
      const tag = FrameTag.Builder.create()
        .withName('feet-planted')
        .withFrames(0, 4)
        .build();

      expect(tag.name).to.equal('feet-planted');
      expect(tag.frames).to.have.length(2);
      expect(tag.frames).to.include(0);
      expect(tag.frames).to.include(4);
    });

    it('should freeze frames array', () => {
      const tag = FrameTag.Builder.create()
        .withName('test')
        .withFrames(1, 2, 3)
        .build();

      expect(Object.isFrozen(tag.frames)).to.be.true;
    });
  });

  describe('hasFrame', () => {
    const tag = FrameTag.Builder.create()
      .withName('impact')
      .withFrames(3, 7)
      .build();

    it('should return true for tagged frames', () => {
      expect(tag.hasFrame(3)).to.be.true;
      expect(tag.hasFrame(7)).to.be.true;
    });

    it('should return false for untagged frames', () => {
      expect(tag.hasFrame(0)).to.be.false;
      expect(tag.hasFrame(5)).to.be.false;
    });

    it('should floor fractional frame numbers', () => {
      expect(tag.hasFrame(3.5)).to.be.true;
      expect(tag.hasFrame(3.9)).to.be.true;
      expect(tag.hasFrame(2.9)).to.be.false;
    });
  });
});

describe('AnimationClip', () => {
  describe('Builder.fromData', () => {
    it('should build from minimal data', () => {
      const clip = AnimationClip.Builder.fromData({
        id: 'from-data-clip',
        name: 'From Data Clip',
        frameCount: 10,
      }).build();

      expect(clip.id).to.equal('from-data-clip');
      expect(clip.name).to.equal('From Data Clip');
      expect(clip.frameCount).to.equal(10);
      expect(clip.frameRate).to.equal(12); // default
      expect(clip.loopMode).to.equal('loop'); // default
      expect(clip.loopPoint).to.equal(0); // default
    });

    it('should build from full data', () => {
      const sampler = AnimationSampler.Builder.create()
        .withId('test-sampler')
        .withSequentialFrames(4)
        .build();

      const channel = AnimationChannel.Builder.create()
        .withSampler('test-sampler')
        .withTarget(TestBodyLayer as SpriteLayerClass, AnimatableProperty.FRAME_INDEX)
        .build();

      const tag = FrameTag.Builder.create().withName('test-tag').withFrames(0).build();

      const clip = AnimationClip.Builder.fromData({
        id: 'full-data-clip',
        name: 'Full Data Clip',
        frameCount: 4,
        frameRate: 24,
        loopMode: 'ping-pong',
        loopPoint: 1,
        samplers: [sampler],
        channels: [channel],
        tags: [tag],
      }).build();

      expect(clip.frameRate).to.equal(24);
      expect(clip.loopMode).to.equal('ping-pong');
      expect(clip.loopPoint).to.equal(1);
      expect(clip.samplers).to.have.length(1);
      expect(clip.channels).to.have.length(1);
      expect(clip.tags).to.have.length(1);
    });
  });

  let walkClip: AnimationClip;

  beforeEach(() => {
    const bodySampler = AnimationSampler.Builder.create()
      .withId('body-frames')
      .withInterpolation(InterpolationMode.STEP)
      .withSequentialFrames(4)
      .build();

    const hairBounceSampler = AnimationSampler.Builder.create()
      .withId('hair-bounce')
      .withInterpolation(InterpolationMode.LINEAR)
      .withKeyframes([0, 1, 2, 3, 4], [0, -1, 0, -1, 0])
      .build();

    const bodyChannel = AnimationChannel.Builder.create()
      .withSampler('body-frames')
      .withTarget(TestBodyLayer as SpriteLayerClass, AnimatableProperty.FRAME_INDEX)
      .build();

    const hairChannel = AnimationChannel.Builder.create()
      .withSampler('hair-bounce')
      .withTarget(TestHairLayer as SpriteLayerClass, AnimatableProperty.OFFSET_Y)
      .build();

    const feetTag = FrameTag.Builder.create()
      .withName('feet-planted')
      .withFrames(0, 2)
      .build();

    walkClip = AnimationClip.Builder.create()
      .withId('character-walk')
      .withName('Walk Cycle')
      .withFrameCount(4)
      .withFrameRate(12)
      .withLoopMode('loop')
      .withLoopPoint(0)
      .withSampler(bodySampler)
      .withSampler(hairBounceSampler)
      .withChannel(bodyChannel)
      .withChannel(hairChannel)
      .withTag(feetTag)
      .build();
  });

  describe('Builder', () => {
    it('should build complete clip', () => {
      expect(walkClip.id).to.equal('character-walk');
      expect(walkClip.name).to.equal('Walk Cycle');
      expect(walkClip.frameCount).to.equal(4);
      expect(walkClip.frameRate).to.equal(12);
      expect(walkClip.loopMode).to.equal('loop');
      expect(walkClip.loopPoint).to.equal(0);
    });

    it('should include samplers', () => {
      expect(walkClip.samplers).to.have.length(2);
      expect(walkClip.samplers[0].id).to.equal('body-frames');
      expect(walkClip.samplers[1].id).to.equal('hair-bounce');
    });

    it('should include channels', () => {
      expect(walkClip.channels).to.have.length(2);
      expect(walkClip.channels[0].targetLayerClass).to.equal(TestBodyLayer);
      expect(walkClip.channels[1].targetLayerClass).to.equal(TestHairLayer);
    });

    it('should include tags', () => {
      expect(walkClip.tags).to.have.length(1);
      expect(walkClip.tags[0].name).to.equal('feet-planted');
    });

    it('should freeze arrays', () => {
      expect(Object.isFrozen(walkClip.samplers)).to.be.true;
      expect(Object.isFrozen(walkClip.channels)).to.be.true;
      expect(Object.isFrozen(walkClip.tags)).to.be.true;
    });
  });

  describe('getSampler', () => {
    it('should return sampler by id', () => {
      const sampler = walkClip.getSampler('body-frames');
      expect(sampler).to.exist;
      expect(sampler!.id).to.equal('body-frames');
    });

    it('should return undefined for unknown id', () => {
      const sampler = walkClip.getSampler('nonexistent');
      expect(sampler).to.be.undefined;
    });
  });

  describe('getTag', () => {
    it('should return tag by name', () => {
      const tag = walkClip.getTag('feet-planted');
      expect(tag).to.exist;
      expect(tag!.name).to.equal('feet-planted');
    });

    it('should return undefined for unknown name', () => {
      const tag = walkClip.getTag('nonexistent');
      expect(tag).to.be.undefined;
    });
  });

  describe('hasTagAtFrame', () => {
    it('should return true for frame with tag', () => {
      expect(walkClip.hasTagAtFrame('feet-planted', 0)).to.be.true;
      expect(walkClip.hasTagAtFrame('feet-planted', 2)).to.be.true;
    });

    it('should return false for frame without tag', () => {
      expect(walkClip.hasTagAtFrame('feet-planted', 1)).to.be.false;
      expect(walkClip.hasTagAtFrame('feet-planted', 3)).to.be.false;
    });

    it('should return false for unknown tag', () => {
      expect(walkClip.hasTagAtFrame('unknown', 0)).to.be.false;
    });
  });

  describe('getDuration', () => {
    it('should calculate duration from frameCount and frameRate', () => {
      expect(walkClip.getDuration()).to.equal(4 / 12); // ~0.333 seconds
    });
  });

  describe('loop modes', () => {
    it('should support loop mode', () => {
      const clip = AnimationClip.Builder.create()
        .withId('loop-test')
        .withName('Loop Test')
        .withFrameCount(4)
        .withFrameRate(12)
        .withLoopMode('loop')
        .build();

      expect(clip.loopMode).to.equal('loop');
    });

    it('should support ping-pong mode', () => {
      const clip = AnimationClip.Builder.create()
        .withId('pingpong-test')
        .withName('Ping Pong Test')
        .withFrameCount(4)
        .withFrameRate(12)
        .withLoopMode('ping-pong')
        .build();

      expect(clip.loopMode).to.equal('ping-pong');
    });

    it('should support none mode', () => {
      const clip = AnimationClip.Builder.create()
        .withId('noloop-test')
        .withName('No Loop Test')
        .withFrameCount(4)
        .withFrameRate(12)
        .withLoopMode('none')
        .build();

      expect(clip.loopMode).to.equal('none');
    });
  });
});

