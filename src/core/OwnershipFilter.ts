/**
 * Utilities for filtering components based on ownership visibility rules.
 */

import { Entity } from './Entity';
import { BaseComponent } from './Component';
import { ReadVisibility, ComponentOwnership, DEFAULT_OWNERSHIP } from './Ownership';
import { ClientRefComponent } from '../components/ClientRef';
import { canAutoSerialize } from '@src/serialization';

/**
 * Whitelist checker function type.
 * Used for WHITELIST visibility to determine if a client can see a component.
 */
export type WhitelistChecker = (
    clientId: string, 
    componentType: string,
    entity: Entity
) => boolean;

/**
 * Get the ownership configuration for a component on an entity.
 * Checks instance-level override first, then falls back to class-level default.
 */
export function getComponentOwnership(
    entity: Entity,
    componentClass: { name: string; ownership?: ComponentOwnership }
): ComponentOwnership {
    // Check for instance-level override
    const override = entity.getComponentOwnershipOverride(componentClass.name);
    if (override) {
        return override;
    }
    
    // Fall back to class-level default
    return componentClass.ownership ?? DEFAULT_OWNERSHIP;
}

/**
 * Check if a component is visible to a specific recipient.
 * 
 * @param entity The entity containing the component
 * @param componentClass The component class to check
 * @param recipientClientId The client ID of the recipient (null for server)
 * @param whitelistChecker Optional function to check whitelist access
 * @returns true if the component is visible to the recipient
 */
export function isComponentVisible(
    entity: Entity,
    componentClass: { name: string; ownership?: ComponentOwnership },
    recipientClientId: string | null,
    whitelistChecker?: WhitelistChecker
): boolean {
    const ownership = getComponentOwnership(entity, componentClass);
    
    // Server always sees everything
    if (recipientClientId === null) {
        return true;
    }
    
    switch (ownership.read) {
        case ReadVisibility.ALL_CLIENTS:
            return true;
            
        case ReadVisibility.SERVER_ONLY:
            return false;
            
        case ReadVisibility.OWNER_ONLY: {
            const clientRef = entity.getComponent(ClientRefComponent);
            return clientRef?.clientId === recipientClientId;
        }
            
        case ReadVisibility.WHITELIST:
            if (!whitelistChecker) {
                // No whitelist checker provided, deny by default
                return false;
            }
            return whitelistChecker(recipientClientId, componentClass.name, entity);
            
        default:
            return false;
    }
}

/**
 * Get all components on an entity that are visible to a specific recipient.
 * 
 * @param entity The entity to filter components for
 * @param recipientClientId The client ID of the recipient (null for server)
 * @param whitelistChecker Optional function to check whitelist access
 * @returns Array of visible components
 */
export function getVisibleComponents(
    entity: Entity,
    recipientClientId: string | null,
    whitelistChecker?: WhitelistChecker
): BaseComponent[] {
    const visibleComponents: BaseComponent[] = [];
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    for (const [type, component] of entity.components) {
        if (!canAutoSerialize(component)) {
            continue;
        }

        // Get the component's constructor to access static ownership
        const componentClass = component.constructor as { 
            name: string; 
            ownership?: ComponentOwnership 
        };
        
        if (isComponentVisible(entity, componentClass, recipientClientId, whitelistChecker)) {
            visibleComponents.push(component);
        }
    }
    
    return visibleComponents;
}

/**
 * Filter a map of entities to only include those with components visible to a recipient.
 * Returns a map of entity ID to visible components.
 * 
 * @param entities Map of entities to filter
 * @param recipientClientId The client ID of the recipient (null for server)
 * @param whitelistChecker Optional function to check whitelist access
 * @returns Map of entity ID to array of visible components
 */
export function filterEntitiesForRecipient(
    entities: Map<string, Entity>,
    recipientClientId: string | null,
    whitelistChecker?: WhitelistChecker
): Map<string, BaseComponent[]> {
    const result = new Map<string, BaseComponent[]>();
    
    for (const [entityId, entity] of entities) {
        const visibleComponents = getVisibleComponents(
            entity, 
            recipientClientId, 
            whitelistChecker
        );
        
        // Only include entities that have at least one visible component
        if (visibleComponents.length > 0) {
            result.set(entityId, visibleComponents);
        }
    }
    
    return result;
}

