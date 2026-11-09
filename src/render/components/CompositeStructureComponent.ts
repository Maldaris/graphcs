/**
 * Component that defines attachment slots for dynamically attached sprite layers.
 */

import { BaseComponent } from '../../core/Component';
import { DirtyFlag } from '../../core/DirtyFlag';
import { NetworkField } from '../../serialization/registry';
import { FieldSerializer } from '../../serialization/fields';
import { autoSerializeComponent, autoDeserializeComponent } from '../../serialization/autoserdes';
import { SerializedComponent } from '../../serialization/types';
import { SpriteLayerComponent } from './SpriteLayerComponent';
import { RenderedBy } from '../registry/RenderSystemRegistry';
import { CompositeRenderSystem } from '../systems/CompositeRenderSystem';

/**
 * Custom serializer for attached layers map.
 * Handles Map<string, SpriteLayerComponent[]> with proper component serialization.
 */
const AttachedLayersSerializer: FieldSerializer<Map<string, SpriteLayerComponent[]>> = {
  serialize(value: Map<string, SpriteLayerComponent[]>): unknown {
    // Convert to array of [slotName, serializedComponents[]]
    const entries: Array<[string, SerializedComponent[]]> = [];
    for (const [slotName, layers] of value.entries()) {
      const serializedLayers = layers.map(layer => autoSerializeComponent(layer));
      entries.push([slotName, serializedLayers]);
    }
    return entries;
  },
  deserialize(value: unknown): Map<string, SpriteLayerComponent[]> {
    const entries = value as Array<[string, SerializedComponent[]]>;
    const map = new Map<string, SpriteLayerComponent[]>();
    for (const [slotName, serializedLayers] of entries) {
      const layers = serializedLayers.map(data => autoDeserializeComponent(data) as SpriteLayerComponent);
      map.set(slotName, layers);
    }
    return map;
  },
};

/**
 * Custom serializer for slot metadata map.
 * Handles Map<string, AttachmentSlot> as array of entries.
 */
const SlotMetadataSerializer: FieldSerializer<Map<string, AttachmentSlot>> = {
  serialize(value: Map<string, AttachmentSlot>): unknown {
    return Array.from(value.entries());
  },
  deserialize(value: unknown): Map<string, AttachmentSlot> {
    return new Map(value as Array<[string, AttachmentSlot]>);
  },
};

/**
 * Attachment slot definition with position offset and z-order.
 * Subclasses define these as static properties.
 */
export type AttachmentSlot = {
  /** Unique name for this slot (used as map key) */
  readonly name: string;
  /** Default offset from entity position for attached sprites */
  readonly defaultOffset: { x: number; y: number };
  /** Z-order for rendering (lower = behind) */
  readonly zOrder: number;
};

/**
 * Component that provides attachment slots for dynamic sprite layer attachment.
 *
 * Subclasses define their own attachment slots as static properties.
 * Other systems can attach/detach layers to slots dynamically.
 *
 * Features:
 * - Stacked attachments: multiple layers can attach to the same slot
 * - Ownership-safe detach: systems only remove what they attached (by reference)
 * - Position offsets: slots define where attached sprites are positioned
 *
 * @example
 * ```typescript
 * class PlayerAppearance extends CompositeStructureComponent {
 *   static readonly Attachments = {
 *     LeftHand: { name: 'LeftHand', defaultOffset: { x: -8, y: 4 }, zOrder: 15 },
 *     RightHand: { name: 'RightHand', defaultOffset: { x: 8, y: 4 }, zOrder: 15 },
 *   } as const;
 * }
 *
 * // Attach an item sprite to the left hand
 * appearance.attachTo(PlayerAppearance.Attachments.LeftHand, itemSprite);
 *
 * // Later, detach only that specific sprite
 * appearance.detach(PlayerAppearance.Attachments.LeftHand, itemSprite);
 * ```
 */
@RenderedBy(CompositeRenderSystem, () => new CompositeRenderSystem())
export class CompositeStructureComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.APPEARANCE;

  /**
   * Stacked attachments per slot (keyed by slot.name for serialization).
   * Each slot can have multiple layers attached.
   */
  @NetworkField({ serializer: AttachedLayersSerializer })
  private _attachedLayers: Map<string, SpriteLayerComponent[]>;

  /**
   * Track slot metadata for rendering (slot.name -> slot object).
   * Populated when layers are attached.
   */
  @NetworkField({ serializer: SlotMetadataSerializer })
  private _slotMetadata: Map<string, AttachmentSlot>;

  constructor(
    attachedLayers?: Map<string, SpriteLayerComponent[]>,
    slotMetadata?: Map<string, AttachmentSlot>,
  ) {
    super();
    this._attachedLayers = attachedLayers ?? new Map();
    this._slotMetadata = slotMetadata ?? new Map();
  }

  /**
   * Attach a layer to a slot (stacks with existing layers).
   * 
   * @param slot The attachment slot definition
   * @param layer The sprite layer to attach
   */
  attachTo(slot: AttachmentSlot, layer: SpriteLayerComponent): void {
    const existing = this._attachedLayers.get(slot.name) ?? [];
    this._attachedLayers.set(slot.name, [...existing, layer]);
    this._slotMetadata.set(slot.name, slot);
  }

  /**
   * Remove a specific layer from a slot (ownership-safe).
   * Only removes if the exact layer reference is found.
   * 
   * @param slot The attachment slot definition
   * @param layer The sprite layer to detach
   * @returns True if the layer was found and removed
   */
  detach(slot: AttachmentSlot, layer: SpriteLayerComponent): boolean {
    const existing = this._attachedLayers.get(slot.name);
    if (!existing) return false;
    
    const filtered = existing.filter(l => l !== layer);
    if (filtered.length === existing.length) return false;
    
    if (filtered.length === 0) {
      this._attachedLayers.delete(slot.name);
      this._slotMetadata.delete(slot.name);
    } else {
      this._attachedLayers.set(slot.name, filtered);
    }
    return true;
  }

  /**
   * Clear all layers at a slot.
   * Use sparingly - prefer detach() for ownership-safe removal.
   * 
   * @param slot The attachment slot definition
   */
  detachAll(slot: AttachmentSlot): void {
    this._attachedLayers.delete(slot.name);
    this._slotMetadata.delete(slot.name);
  }

  /**
   * Get all layers attached at a slot.
   * 
   * @param slot The attachment slot definition
   * @returns Read-only array of attached layers
   */
  getAttachments(slot: AttachmentSlot): readonly SpriteLayerComponent[] {
    return this._attachedLayers.get(slot.name) ?? [];
  }

  /**
   * Get slot metadata for rendering.
   * 
   * @param slotName The slot name
   * @returns The slot definition or undefined
   */
  getSlotMetadata(slotName: string): AttachmentSlot | undefined {
    return this._slotMetadata.get(slotName);
  }

  /**
   * Get the attached layers map for iteration.
   * Used by render systems.
   * 
   * @returns Map of slot name to layer arrays
   */
  getAttachedLayersMap(): ReadonlyMap<string, readonly SpriteLayerComponent[]> {
    return this._attachedLayers;
  }

  /**
   * Check if any layers are attached to any slot.
   */
  hasAttachments(): boolean {
    return this._attachedLayers.size > 0;
  }

  /**
   * Get total count of attached layers across all slots.
   */
  getAttachmentCount(): number {
    let count = 0;
    for (const layers of this._attachedLayers.values()) {
      count += layers.length;
    }
    return count;
  }

  static Builder = class CompositeStructureBuilder {
    _attachedLayers: Map<string, SpriteLayerComponent[]> = new Map();
    _slotMetadata: Map<string, AttachmentSlot> = new Map();

    static create(): CompositeStructureBuilder {
      return new CompositeStructureBuilder();
    }

    static fromData(data: {
      _attachedLayers?: Map<string, SpriteLayerComponent[]>;
      _slotMetadata?: Map<string, AttachmentSlot>;
    }): CompositeStructureBuilder {
      const builder = CompositeStructureBuilder.create();
      if (data._attachedLayers) {
        builder._attachedLayers = new Map(data._attachedLayers);
      }
      if (data._slotMetadata) {
        builder._slotMetadata = new Map(data._slotMetadata);
      }
      return builder;
    }

    /**
     * Pre-attach a layer to a slot during building.
     */
    withAttachment(slot: AttachmentSlot, layer: SpriteLayerComponent): this {
      const existing = this._attachedLayers.get(slot.name) ?? [];
      this._attachedLayers.set(slot.name, [...existing, layer]);
      this._slotMetadata.set(slot.name, slot);
      return this;
    }

    build(): CompositeStructureComponent {
      return new CompositeStructureComponent(
        new Map(this._attachedLayers),
        new Map(this._slotMetadata),
      );
    }
  };
}
