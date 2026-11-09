/**
 * Native component for client identity reference.
 * 
 * Attach to entities to indicate which client "owns" them.
 * Used by the ownership system to validate write authority
 * and filter visibility.
 */

import { BaseComponent } from '../core/Component';
import { DirtyFlag } from '../core/DirtyFlag';

/**
 * Component that references a connected client.
 * 
 * This is the native graphcs component that implementations
 * can use directly or extend for additional client metadata.
 * 
 * @example
 * ```typescript
 * // Attach to a player entity
 * const clientRef = ClientRefComponent.Builder.create()
 *     .withClientId('abc-123')
 *     .withLabel('Player 1')
 *     .build();
 * playerEntity.addComponent(clientRef);
 * ```
 */
export class ClientRefComponent extends BaseComponent {
    static readonly dirtyFlag = DirtyFlag.METADATA;
    
    /** Unique identifier for the connected client */
    public readonly clientId: string;
    
    /** Optional human-readable label (e.g., player name) */
    public readonly label?: string;
    
    constructor(clientId: string, label?: string) {
        super();
        this.clientId = clientId;
        this.label = label;
    }
    
    /**
     * Builder for ClientRefComponent.
     * 
     * Note: fromData accepts Record<string, unknown> for compatibility with
     * subclasses that use @Networked() and DeserializedData.
     */
    static Builder = class {
        public _clientId = '';
        public _label?: string;
        
        static create() { 
            return new this(); 
        }
        
        static fromData(data: Record<string, unknown>) {
            return this.create()
                .withClientId(data.clientId as string)
                .withLabel(data.label as string | undefined);
        }
        
        withClientId(clientId: string) { 
            this._clientId = clientId; 
            return this; 
        }
        
        withLabel(label: string | undefined) { 
            this._label = label; 
            return this; 
        }
        
        build(): ClientRefComponent { 
            if (!this._clientId) {
                throw new Error('ClientRefComponent requires a clientId');
            }
            return new ClientRefComponent(this._clientId, this._label); 
        }
    };
}

