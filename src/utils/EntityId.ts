import { v4 as uuidv4 } from 'uuid';

/**
 * Type alias for entity IDs
 */
export type EntityId = string;

/**
 * Generates a new unique entity ID
 * @returns A unique entity ID
 */
export function generateEntityId(): EntityId {
  return uuidv4();
}

/**
 * Validates if a string is a valid entity ID
 * @param id The ID to validate
 * @returns True if the ID is a valid entity ID
 */
export function isValidEntityId(id: string): boolean {
  // Simple validation for UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(id);
} 