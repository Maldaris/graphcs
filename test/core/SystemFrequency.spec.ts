import { describe, it, beforeEach } from 'mocha';
import { expect } from 'chai';
import { SystemFrequency } from '@src/core/SystemFrequency';

describe('SystemFrequency', () => {
  const DEFAULT_BASE_TICK_RATE = 16;
  const CUSTOM_BASE_TICK_RATE = 33.33;

  describe('Predefined frequency levels', () => {
    it('should define EVERY_TICK frequency level', () => {
      expect(SystemFrequency.EVERY_TICK).to.equal(1 << 0);
    });

    it('should define HIGH frequency level', () => {
      expect(SystemFrequency.HIGH).to.equal(1 << 8);
    });

    it('should define NORMAL frequency level', () => {
      expect(SystemFrequency.NORMAL).to.equal(1 << 16);
    });

    it('should define LOW frequency level', () => {
      expect(SystemFrequency.LOW).to.equal(1 << 24);
    });

    it('should define VERY_LOW frequency level', () => {
      expect(SystemFrequency.VERY_LOW).to.equal(1 << 31);
    });
  });

  describe('custom frequency creation', () => {
    it('should create custom frequency at bit position 4', () => {
      expect(SystemFrequency.custom(4)).to.equal(1 << 4);
    });

    it('should create custom frequency at bit position 12', () => {
      expect(SystemFrequency.custom(12)).to.equal(1 << 12);
    });

    it('should create custom frequency at bit position 20', () => {
      expect(SystemFrequency.custom(20)).to.equal(1 << 20);
    });

    it('should throw error for negative bit position', () => {
      expect(() => SystemFrequency.custom(-1)).to.throw();
    });

    it('should throw error for bit position greater than 31', () => {
      expect(() => SystemFrequency.custom(32)).to.throw();
    });
  });

  describe('getIntervalMs with predefined frequencies', () => {
    it('should calculate EVERY_TICK interval correctly', () => {
      expect(SystemFrequency.getIntervalMs(SystemFrequency.EVERY_TICK)).to.be.closeTo(DEFAULT_BASE_TICK_RATE, 0.1);
    });

    it('should calculate HIGH interval greater than EVERY_TICK', () => {
      expect(SystemFrequency.getIntervalMs(SystemFrequency.HIGH)).to.be.greaterThan(
        SystemFrequency.getIntervalMs(SystemFrequency.EVERY_TICK)
      );
    });

    it('should calculate NORMAL interval greater than HIGH', () => {
      expect(SystemFrequency.getIntervalMs(SystemFrequency.NORMAL)).to.be.greaterThan(
        SystemFrequency.getIntervalMs(SystemFrequency.HIGH)
      );
    });

    it('should calculate LOW interval greater than NORMAL', () => {
      expect(SystemFrequency.getIntervalMs(SystemFrequency.LOW)).to.be.greaterThan(
        SystemFrequency.getIntervalMs(SystemFrequency.NORMAL)
      );
    });

    it('should calculate VERY_LOW interval greater than LOW', () => {
      expect(SystemFrequency.getIntervalMs(SystemFrequency.VERY_LOW)).to.be.greaterThan(
        SystemFrequency.getIntervalMs(SystemFrequency.LOW)
      );
    });
  });

  describe('getIntervalMs with custom base tick rate', () => {
    it('should respect custom base tick rate for EVERY_TICK', () => {
      expect(SystemFrequency.getIntervalMs(SystemFrequency.EVERY_TICK, CUSTOM_BASE_TICK_RATE))
        .to.be.closeTo(CUSTOM_BASE_TICK_RATE, 0.1);
    });

    it('should scale NORMAL frequency with custom base rate', () => {
      const normalDefaultRate = SystemFrequency.getIntervalMs(SystemFrequency.NORMAL);
      const normalCustomRate = SystemFrequency.getIntervalMs(SystemFrequency.NORMAL, CUSTOM_BASE_TICK_RATE);
      
      const ratio = normalCustomRate / normalDefaultRate;
      expect(ratio).to.be.closeTo(CUSTOM_BASE_TICK_RATE / 16.67, 0.1);
    });
  });

  describe('custom frequency intervals', () => {
    let custom4: number;
    let custom12: number;
    let custom20: number;

    beforeEach(() => {
      custom4 = SystemFrequency.getIntervalMs(SystemFrequency.custom(4));
      custom12 = SystemFrequency.getIntervalMs(SystemFrequency.custom(12));
      custom20 = SystemFrequency.getIntervalMs(SystemFrequency.custom(20));
    });

    it('should order custom frequencies correctly', () => {
      expect(custom4).to.be.lessThan(custom12);
    });

    it('should order custom12 less than custom20', () => {
      expect(custom12).to.be.lessThan(custom20);
    });

    it('should place custom4 between EVERY_TICK and HIGH', () => {
      expect(custom4).to.be.greaterThan(SystemFrequency.getIntervalMs(SystemFrequency.EVERY_TICK));
      expect(custom4).to.be.lessThan(SystemFrequency.getIntervalMs(SystemFrequency.HIGH));
    });

    it('should place custom12 between HIGH and NORMAL', () => {
      expect(custom12).to.be.greaterThan(SystemFrequency.getIntervalMs(SystemFrequency.HIGH));
      expect(custom12).to.be.lessThan(SystemFrequency.getIntervalMs(SystemFrequency.NORMAL));
    });

    it('should place custom20 between NORMAL and LOW', () => {
      expect(custom20).to.be.greaterThan(SystemFrequency.getIntervalMs(SystemFrequency.NORMAL));
      expect(custom20).to.be.lessThan(SystemFrequency.getIntervalMs(SystemFrequency.LOW));
    });
  });
}); 