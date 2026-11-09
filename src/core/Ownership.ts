/**
 * Component ownership and visibility model.
 * 
 * Ownership defines who can modify a component (write authority)
 * and who can see it (read visibility).
 */

/**
 * Write authority - determines who can modify a component
 */
export enum WriteAuthority {
    /** Only the server can modify this component */
    SERVER_ONLY = 'SERVER_ONLY',
    /** Only the owning client (and server) can modify this component */
    CLIENT_OWNER = 'CLIENT_OWNER',
    /** Anyone can modify this component */
    ANY = 'ANY'
}

/**
 * Read visibility - determines who can see a component
 */
export enum ReadVisibility {
    /** All clients can see this component */
    ALL_CLIENTS = 'ALL_CLIENTS',
    /** Only the owning client can see this component */
    OWNER_ONLY = 'OWNER_ONLY',
    /** Server-only, never synced to any client */
    SERVER_ONLY = 'SERVER_ONLY',
    /** Only whitelisted clients can see this component */
    WHITELIST = 'WHITELIST'
}

/**
 * Component ownership configuration
 */
export type ComponentOwnership = {
    write: WriteAuthority;
    read: ReadVisibility;
};

/**
 * Preset ownership configurations for common patterns
 */
export const OwnershipPresets = {
    /** Server controls, all clients see (e.g., NPC positions, game state) */
    SERVER_AUTHORITATIVE: { 
        write: WriteAuthority.SERVER_ONLY, 
        read: ReadVisibility.ALL_CLIENTS 
    } as ComponentOwnership,
    
    /** Client controls their own, all clients see (e.g., player position) */
    CLIENT_AUTHORITATIVE: { 
        write: WriteAuthority.CLIENT_OWNER, 
        read: ReadVisibility.ALL_CLIENTS 
    } as ComponentOwnership,
    
    /** Client controls, only they see (e.g., local UI state, personal settings) */
    CLIENT_PRIVATE: { 
        write: WriteAuthority.CLIENT_OWNER, 
        read: ReadVisibility.OWNER_ONLY 
    } as ComponentOwnership,
    
    /** Server controls, no clients see (e.g., AI state, hidden triggers) */
    SERVER_PRIVATE: { 
        write: WriteAuthority.SERVER_ONLY, 
        read: ReadVisibility.SERVER_ONLY 
    } as ComponentOwnership,
    
    /** Server controls, only whitelisted clients see (e.g., admin tools) */
    ADMIN_ONLY: { 
        write: WriteAuthority.SERVER_ONLY, 
        read: ReadVisibility.WHITELIST 
    } as ComponentOwnership,
    
    /** Anyone can modify, everyone sees (default, most permissive) */
    PUBLIC: {
        write: WriteAuthority.ANY,
        read: ReadVisibility.ALL_CLIENTS
    } as ComponentOwnership,
} as const;

/**
 * Default ownership for components that don't specify one
 */
export const DEFAULT_OWNERSHIP: ComponentOwnership = OwnershipPresets.SERVER_AUTHORITATIVE;

