import "reflect-metadata";
import { EventClass, BaseEvent, EventBuilder } from "../utils/EventTypes";
import { InputModifiers } from "../utils/InputEvents";

// ============================================
// Hotkey-Mappable Event Builder Interface
// ============================================

/**
 * Interface for event builders that support hotkey mapping.
 * Events that want to be transformed from KeyInputEvent should
 * implement these optional methods on their Builder class.
 */
export interface HotkeyMappableBuilder<T extends BaseEvent> extends EventBuilder<T> {
  /** Set the action (key down/up) */
  withAction?(action: 'down' | 'up'): this;
  
  /** Set the modifier keys state */
  withModifiers?(modifiers: InputModifiers): this;
  
  /** Set the source entity ID */
  withSourceEntityId?(id?: string): this;
  
  /** Set the source client ID */
  withSourceClientId?(id: string): this;
}

// ============================================
// Key Constants
// ============================================

/**
 * Standard key codes for hotkey binding.
 * Values match KeyboardEvent.key for common keys.
 */
export const Keys = {
  // Letters
  A: "a",
  B: "b",
  C: "c",
  D: "d",
  E: "e",
  F: "f",
  G: "g",
  H: "h",
  I: "i",
  J: "j",
  K: "k",
  L: "l",
  M: "m",
  N: "n",
  O: "o",
  P: "p",
  Q: "q",
  R: "r",
  S: "s",
  T: "t",
  U: "u",
  V: "v",
  W: "w",
  X: "x",
  Y: "y",
  Z: "z",

  // Numbers
  NUM_0: "0",
  NUM_1: "1",
  NUM_2: "2",
  NUM_3: "3",
  NUM_4: "4",
  NUM_5: "5",
  NUM_6: "6",
  NUM_7: "7",
  NUM_8: "8",
  NUM_9: "9",

  // Function keys
  F1: "F1",
  F2: "F2",
  F3: "F3",
  F4: "F4",
  F5: "F5",
  F6: "F6",
  F7: "F7",
  F8: "F8",
  F9: "F9",
  F10: "F10",
  F11: "F11",
  F12: "F12",

  // Special keys
  SPACE: " ",
  ENTER: "Enter",
  ESCAPE: "Escape",
  TAB: "Tab",
  BACKSPACE: "Backspace",
  DELETE: "Delete",
  INSERT: "Insert",

  // Arrow keys
  ARROW_UP: "ArrowUp",
  ARROW_DOWN: "ArrowDown",
  ARROW_LEFT: "ArrowLeft",
  ARROW_RIGHT: "ArrowRight",

  // Navigation
  HOME: "Home",
  END: "End",
  PAGE_UP: "PageUp",
  PAGE_DOWN: "PageDown",

  // Punctuation/symbols
  COMMA: ",",
  PERIOD: ".",
  SLASH: "/",
  BACKSLASH: "\\",
  SEMICOLON: ";",
  QUOTE: "'",
  BRACKET_LEFT: "[",
  BRACKET_RIGHT: "]",
  MINUS: "-",
  EQUALS: "=",
  BACKTICK: "`",
} as const;

export type KeyCode = (typeof Keys)[keyof typeof Keys] | string;

// ============================================
// Hotkey Binding Types
// ============================================

/**
 * Modifier key requirements for a hotkey binding
 */
export type HotkeyModifiers = {
  shift?: boolean;
  ctrl?: boolean;
  alt?: boolean;
  meta?: boolean;
};

/**
 * A registered hotkey binding
 */
export type HotkeyBinding = {
  key: KeyCode;
  modifiers?: HotkeyModifiers;
  eventClass: EventClass;
};

// ============================================
// Input Mapping Registry
// ============================================

/**
 * Registry for hotkey-to-event mappings.
 *
 * Hotkeys are registered via the @Hotkey() decorator on event classes,
 * and can be remapped at runtime for settings/customization.
 *
 * @example
 * ```typescript
 * // Register via decorator (on event class)
 * @Hotkey(Keys.W)
 * class MoveUpEvent extends MovementEvent { ... }
 *
 * // Lookup at runtime
 * const EventClass = InputMappingRegistry.getEventClass('w', modifiers);
 *
 * // Remap at runtime (for settings)
 * InputMappingRegistry.remap(MoveUpEvent, Keys.ARROW_UP);
 * ```
 */
export class InputMappingRegistry {
  /** Map from binding key string to hotkey binding */
  private static bindings = new Map<string, HotkeyBinding>();

  /** Reverse map from event class to binding key for remapping */
  private static eventToBindingKey = new Map<EventClass, string>();

  /**
   * Create a composite key for lookup.
   * Format: "ctrl+shift+alt+meta+key" (modifiers in fixed order)
   */
  private static toBindingKey(
    key: KeyCode,
    modifiers?: HotkeyModifiers
  ): string {
    const parts: string[] = [];
    if (modifiers?.ctrl) parts.push("ctrl");
    if (modifiers?.shift) parts.push("shift");
    if (modifiers?.alt) parts.push("alt");
    if (modifiers?.meta) parts.push("meta");
    parts.push(key.toLowerCase());
    return parts.join("+");
  }

  /**
   * Register a hotkey binding for an event class
   */
  static register(
    key: KeyCode,
    eventClass: EventClass,
    modifiers?: HotkeyModifiers
  ): void {
    const bindingKey = this.toBindingKey(key, modifiers);

    // Remove any existing binding for this event class
    const existingKey = this.eventToBindingKey.get(eventClass);
    if (existingKey) {
      this.bindings.delete(existingKey);
    }

    this.bindings.set(bindingKey, { key, modifiers, eventClass });
    this.eventToBindingKey.set(eventClass, bindingKey);
  }

  /**
   * Get the event class for a key press with modifiers.
   * Tries exact match first, then falls back to key-only match.
   */
  static getEventClass(
    key: string,
    modifiers?: InputModifiers
  ): EventClass | undefined {
    // Convert InputModifiers to HotkeyModifiers for lookup
    const hotkeyMods: HotkeyModifiers | undefined = modifiers
      ? {
          ctrl: modifiers.ctrl,
          shift: modifiers.shift,
          alt: modifiers.alt,
          meta: modifiers.meta,
        }
      : undefined;

    // Try exact match with modifiers
    if (
      hotkeyMods &&
      (hotkeyMods.ctrl || hotkeyMods.shift || hotkeyMods.alt || hotkeyMods.meta)
    ) {
      const withMods = this.toBindingKey(key, hotkeyMods);
      const binding = this.bindings.get(withMods);
      if (binding) return binding.eventClass;
    }

    // Fall back to key-only (no modifiers)
    const keyOnly = key.toLowerCase();
    return this.bindings.get(keyOnly)?.eventClass;
  }

  /**
   * Remap an event class to a new hotkey.
   * Use this for runtime hotkey customization (settings menu).
   */
  static remap(
    eventClass: EventClass,
    newKey: KeyCode,
    newModifiers?: HotkeyModifiers
  ): void {
    this.register(newKey, eventClass, newModifiers);
  }

  /**
   * Get the current hotkey binding for an event class.
   * Useful for displaying current bindings in settings UI.
   */
  static getBindingForEvent(eventClass: EventClass): HotkeyBinding | undefined {
    const bindingKey = this.eventToBindingKey.get(eventClass);
    if (!bindingKey) return undefined;
    return this.bindings.get(bindingKey);
  }

  /**
   * Get all registered hotkey bindings.
   * Useful for settings UI.
   */
  static getAllBindings(): HotkeyBinding[] {
    return Array.from(this.bindings.values());
  }

  /**
   * Clear all bindings (mainly for testing)
   */
  static clear(): void {
    this.bindings.clear();
    this.eventToBindingKey.clear();
  }

  /**
   * Check if a key is bound to any event
   */
  static isBound(key: string, modifiers?: InputModifiers): boolean {
    return this.getEventClass(key, modifiers) !== undefined;
  }

  /**
   * Format a binding for display (e.g., "Ctrl+Shift+W")
   */
  static formatBinding(binding: HotkeyBinding): string {
    const parts: string[] = [];
    if (binding.modifiers?.ctrl) parts.push("Ctrl");
    if (binding.modifiers?.shift) parts.push("Shift");
    if (binding.modifiers?.alt) parts.push("Alt");
    if (binding.modifiers?.meta) parts.push("Meta");

    // Format the key nicely
    let keyDisplay = binding.key;
    if (keyDisplay === " ") keyDisplay = "Space";
    else if (keyDisplay.length === 1) keyDisplay = keyDisplay.toUpperCase();

    parts.push(keyDisplay);
    return parts.join("+");
  }
}

// ============================================
// @Hotkey Decorator
// ============================================

/**
 * Decorator to register a default hotkey for an event class.
 *
 * @param key The key code (use Keys.* constants)
 * @param modifiers Optional modifier requirements
 *
 * @example
 * ```typescript
 * @GameEvent({ networkable: true })
 * @Hotkey(Keys.W)
 * export class MoveUpEvent extends MovementEvent { ... }
 *
 * @GameEvent({ networkable: true })
 * @Hotkey(Keys.W, { shift: true })
 * export class SprintUpEvent extends MovementEvent { ... }
 * ```
 */
export function Hotkey(
  key: KeyCode,
  modifiers?: HotkeyModifiers
): ClassDecorator {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  return function <T extends Function>(target: T): T {
    InputMappingRegistry.register(
      key,
      target as unknown as EventClass,
      modifiers
    );
    return target;
  };
}
