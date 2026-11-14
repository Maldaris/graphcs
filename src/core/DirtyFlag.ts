/**
 * Bit flags for tracking which aspects of an entity are dirty (have changed)
 * Uses the lower 16 bits for direct flags and upper 16 bits for child flags
 */
export enum DirtyFlag {
  // Basic flags - use powers of 2 for bitwise operations
  /** Matches nothing. A system filtered on it never walks entities: `execute` is skipped, `afterExecute` still runs. */
  NONE        = 0,          // 0000 0000 0000 0000
  POSITION    = 1 << 0,     // 0000 0000 0000 0001
  PHYSICS     = 1 << 1,     // 0000 0000 0000 0010
  APPEARANCE  = 1 << 2,     // 0000 0000 0000 0100
  ATMOSPHERE  = 1 << 3,     // 0000 0000 0000 1000
  INTERACTION = 1 << 4,     // 0000 0000 0001 0000
  CONTENTS    = 1 << 5,     // 0000 0000 0010 0000
  METADATA    = 1 << 6,     // 0000 0000 0100 0000
  STRUCTURE   = 1 << 7,     // 0000 0000 1000 0000
  UI          = 1 << 8,     // 0000 0001 0000 0000 - Triggers UI reactivity
  SCOPE       = 1 << 9,     // 0000 0010 0000 0000 - Scope container transform / hierarchy
  
  // Combined flags for common operations
  RENDER      = POSITION | APPEARANCE,
  SIMULATION  = PHYSICS | ATMOSPHERE,
  
  // Special masks
  ALL         = 0xFFFF,     // All direct flags
  CHILD_ALL   = 0xFFFF0000, // All child flags

  /**
   * Matches all flags (both direct and child). 
   * @warning PERFORMANCE IMPACT - Use with extreme caution!
   * 
   * Using this flag in systems will force processing of all entities regardless of their 
   * actual dirty state, bypassing the dirty flag optimization entirely. This can 
   * significantly degrade performance in large entity graphs.
   * 
   * Appropriate uses:
   * - Debugging and testing
   * - Systems that genuinely need to process all entities (rare)
   * - Initial setup or world state queries
   * 
   * For production code, prefer specific combinations of flags that accurately
   * represent your system's requirements.
   */
  ALWAYS      = 0xFFFFFFFF, // All flags
}

/**
 * Convert a direct flag to its corresponding child flag
 * @param flag The direct dirty flag
 * @returns The corresponding child flag (shifted to upper 16 bits)
 */
export function toChildFlag(flag: DirtyFlag): number {
  return flag << 16;
}

/**
 * Check if a flag indicates a direct dirty state
 * @param flags Combined flags
 * @param flag Flag to check
 * @returns True if the direct flag is set
 */
export function isDirty(flags: number, flag: DirtyFlag): boolean {
  if (flag === DirtyFlag.ALWAYS) {
    return true;
  }

  return (flags & flag) !== 0 || flag === DirtyFlag.ALL;
}

/**
 * Check if any child has a given dirty flag
 * @param flags Combined flags
 * @param flag Flag to check for children
 * @returns True if any child has the specified dirty flag
 */
export function isChildDirty(flags: number, flag: DirtyFlag): boolean {
  if (flag === DirtyFlag.ALWAYS) {
    return true;
  }

  return (flags & toChildFlag(flag)) !== 0 || flag === DirtyFlag.CHILD_ALL;
}

/**
 * Mark a flag as dirty and return the new combined flags
 * @param currentFlags Current flags value
 * @param flag Flag to mark as dirty
 * @returns New combined flags
 */
export function markDirty(currentFlags: number, flag: DirtyFlag): number {
  return currentFlags | flag;
}

/**
 * Mark a child flag as dirty and return the new combined flags
 * @param currentFlags Current flags value
 * @param flag Flag to mark as dirty for children
 * @returns New combined flags
 */
export function markChildDirty(currentFlags: number, flag: DirtyFlag): number {
  return currentFlags | toChildFlag(flag);
}

/**
 * Clear a dirty flag and return the new combined flags
 * @param currentFlags Current flags value
 * @param flag Flag to clear
 * @returns New combined flags
 */
export function clearDirty(currentFlags: number, flag: DirtyFlag): number {
  return currentFlags & ~flag;
}

/**
 * Clear a child dirty flag and return the new combined flags
 * @param currentFlags Current flags value
 * @param flag Child flag to clear
 * @returns New combined flags
 */
export function clearChildDirty(currentFlags: number, flag: DirtyFlag): number {
  return currentFlags & ~toChildFlag(flag);
} 