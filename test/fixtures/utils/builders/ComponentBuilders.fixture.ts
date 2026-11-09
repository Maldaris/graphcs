import { BaseComponent } from '../../../../src/core/Component';

/**
 * Test position component that extends BaseComponent
 */
export class TestPositionComponent extends BaseComponent {
  constructor(public x: number, public y: number) {
    super();
  }
}

/**
 * Test atmosphere component that extends BaseComponent  
 */
export class TestAtmosphereComponent extends BaseComponent {
  constructor(
    public volume: number,
    public gases: Map<string, number>,
    public temperature: number
  ) {
    super();
  }
}

/**
 * Test sprite component that extends BaseComponent
 */
export class TestSpriteComponent extends BaseComponent {
  constructor(
    public spriteType: string,
    public zIndex: number
  ) {
    super();
  }
}

/**
 * Test weapon component that extends BaseComponent
 */
export class TestWeaponComponent extends BaseComponent {
  constructor(
    public damage: number,
    public range: number,
    public durability: number
  ) {
    super();
  }
}

/**
 * Test fixture component builders for testing.
 * These create proper BaseComponent instances for test purposes.
 */
export class TestComponentBuilders {
  /**
   * Create a position component
   */
  static position(x: number, y: number): { build(): TestPositionComponent } {
    return {
      build: () => new TestPositionComponent(x, y)
    };
  }
  
  /**
   * Create an atmosphere component for testing
   */
  static atmosphere(
    volume: number, 
    initialGases: Record<string, number>,
    temperature: number = 293.15 // Default room temperature in Kelvin
  ): { build(): TestAtmosphereComponent } {
    // Convert the gas record to a Map
    const gasMap = new Map<string, number>();
    Object.entries(initialGases).forEach(([gas, amount]) => {
      gasMap.set(gas, amount);
    });
    
    return {
      build: () => new TestAtmosphereComponent(volume, gasMap, temperature)
    };
  }
  
  /**
   * Create a sprite component for visual representation
   */
  static sprite(
    spriteType: string, 
    zIndex: number = 0
  ): { build(): TestSpriteComponent } {
    return {
      build: () => new TestSpriteComponent(spriteType, zIndex)
    };
  }
  
  /**
   * Create a weapon component for testing
   */
  static weapon(
    damage: number,
    range: number,
    durability: number
  ): { build(): TestWeaponComponent } {
    return {
      build: () => new TestWeaponComponent(damage, range, durability)
    };
  }
}
