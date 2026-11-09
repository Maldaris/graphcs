/**
 * Defines execution frequency for systems using bitflags
 * 
 * The bit position determines relative priority/frequency:
 * - Lower bit positions = higher frequency (runs more often)
 * - Higher bit positions = lower frequency (runs less often)
 * 
 * Examples:
 * - Bit 0 (1<<0): Every tick (60fps)
 * - Bit 8 (1<<8): Every other tick
 * - Bit 16 (1<<16): Every fourth tick
 * - Bit 24 (1<<24): Every eighth tick
 * - Bit 31 (1<<31): Every sixteenth tick
 */
export class SystemFrequency {
  // Pre-defined common frequency levels
  public static readonly EVERY_TICK = 1 << 0;    // Highest priority, every frame (physics, input)
  public static readonly HIGH = 1 << 8;          // High priority (every other tick)
  public static readonly NORMAL = 1 << 16;       // Normal priority (every fourth tick)
  public static readonly LOW = 1 << 24;          // Low priority (every eighth tick)
  public static readonly VERY_LOW = 1 << 31;     // Lowest priority (every sixteenth tick)

  // Map to store bit positions for each frequency value
  private static readonly bitPositionMap = new Map<number, number>([
    [SystemFrequency.EVERY_TICK, 0],
    [SystemFrequency.HIGH, 8],
    [SystemFrequency.NORMAL, 16],
    [SystemFrequency.LOW, 24],
    [SystemFrequency.VERY_LOW, 31]
  ]);

  // Map to store friendly names for debugging
  private static readonly nameMap = new Map<number, string>([
    [SystemFrequency.EVERY_TICK, "EVERY_TICK"],
    [SystemFrequency.HIGH, "HIGH"],
    [SystemFrequency.NORMAL, "NORMAL"],
    [SystemFrequency.LOW, "LOW"],
    [SystemFrequency.VERY_LOW, "VERY_LOW"]
  ]);

  /**
   * Creates a custom frequency at the specified bit position
   * @param bitPosition Position of the bit to set (0-31)
   * @returns Bitflag with the specified bit set
   */
  public static custom(bitPosition: number): number {
    if (bitPosition < 0 || bitPosition > 31) {
      throw new Error('Bit position must be between 0 and 31');
    }
    const value = 1 << bitPosition;
    // Store the bit position for this custom frequency
    this.bitPositionMap.set(value, bitPosition);
    return value;
  }

  /**
   * Calculates milliseconds between executions based on the frequency bitflag
   * @param frequency The frequency bitflag
   * @param baseTickRate Base tick rate in milliseconds (default: 16.67ms = ~60fps)
   * @returns Milliseconds between executions
   */
  public static getIntervalMs(frequency: number, baseTickRate: number = 16): number {
    // Get the bit position from our map, or calculate it
    let bitPosition: number;
    
    if (this.bitPositionMap.has(frequency)) {
      bitPosition = this.bitPositionMap.get(frequency)!;
    } else {
      // Calculate bit position from the frequency value
      // Find the position of the single set bit
      bitPosition = Math.log2(frequency);
      if (!Number.isInteger(bitPosition) || bitPosition < 0 || bitPosition > 31) {
        bitPosition = 0; // Fallback to EVERY_TICK
      }
    }
    
    // For the original predefined frequencies, use exact tick multipliers
    if (frequency === SystemFrequency.EVERY_TICK) {
      return baseTickRate * 1;
    } else if (frequency === SystemFrequency.HIGH) {
      return baseTickRate * 2;
    } else if (frequency === SystemFrequency.NORMAL) {
      return baseTickRate * 4;
    } else if (frequency === SystemFrequency.LOW) {
      return baseTickRate * 8;
    } else if (frequency === SystemFrequency.VERY_LOW) {
      return baseTickRate * 16;
    }
    
    // For custom frequencies, use smooth interpolation
    const tickMultiplier = Math.pow(2, bitPosition / 8);
    return baseTickRate * tickMultiplier;
  }

  /**
   * Get a human-readable name for a frequency value
   * @param frequency The frequency value
   * @returns A string representation of the frequency
   */
  public static toString(frequency: number): string {
    if (this.nameMap.has(frequency)) {
      return this.nameMap.get(frequency)!;
    }
    
    // For custom frequencies, return the bit position
    const bitPosition = this.bitPositionMap.get(frequency);
    if (bitPosition !== undefined) {
      return `CUSTOM(${bitPosition})`;
    }
    
    return `UNKNOWN(${frequency})`;
  }
} 