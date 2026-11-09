import { describe, it } from 'mocha';
import { expect } from 'chai';
import { EntityType } from '@src/core/EntityType';
import { EntityTypeRegistry } from '@src/core/EntityTypeRegistry';
import {
    TestPositionComponentWithBuilder,
    TestAppearanceComponentWithBuilder,
    TestVelocityComponentWithBuilder,
    TestHealthComponentWithBuilder,
} from '../fixtures';

// Helper to generate unique type names per test to avoid collisions
let testCounter = 0;
function uniqueName(base: string): string {
    return `${base}_ET_${++testCounter}`;
}

describe('EntityType', () => {
    describe('Builder', () => {
        it('should create EntityType with typeName', () => {
            const typeName = uniqueName('TestEntity');
            const entityType = EntityType.Builder.create()
                .withTypeName(typeName)
                .build();

            expect(entityType.typeName).to.equal(typeName);
        });

        it('should create EntityType with default loadOrder of 50', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .build();

            expect(entityType.loadOrder).to.equal(50);
        });

        it('should create EntityType with custom loadOrder', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withLoadOrder(10)
                .build();

            expect(entityType.loadOrder).to.equal(10);
        });

        it('should throw error when typeName is not provided', () => {
            expect(() => {
                EntityType.Builder.create().build();
            }).to.throw('EntityType requires a typeName');
        });

        it('should add components with inherit: true by default', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(
                    TestPositionComponentWithBuilder,
                    b => b.withX(10).withY(20)
                )
                .build();

            expect(entityType.components).to.have.lengthOf(1);
            expect(entityType.components[0].componentClass).to.equal(TestPositionComponentWithBuilder);
            expect(entityType.components[0].inherit).to.be.true;
        });

        it('should add components with inherit: false when specified', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(
                    TestPositionComponentWithBuilder,
                    b => b.withX(10).withY(20),
                    false
                )
                .build();

            expect(entityType.components[0].inherit).to.be.false;
        });

        it('should chain multiple components', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), false)
                .withComponent(TestAppearanceComponentWithBuilder, b => b.withShape('circle'), true)
                .withComponent(TestVelocityComponentWithBuilder, b => b.withVx(1).withVy(1), true)
                .build();

            expect(entityType.components).to.have.lengthOf(3);
            expect(entityType.components[0].componentClass).to.equal(TestPositionComponentWithBuilder);
            expect(entityType.components[1].componentClass).to.equal(TestAppearanceComponentWithBuilder);
            expect(entityType.components[2].componentClass).to.equal(TestVelocityComponentWithBuilder);
        });

        it('should register EntityType via register()', () => {
            const typeName = uniqueName('TestEntity');
            const entityType = EntityType.Builder.create()
                .withTypeName(typeName)
                .register();

            expect(EntityTypeRegistry.get(entityType)).to.equal(entityType);
        });

        it('should chain all builder methods fluently', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('Player'))
                .withLoadOrder(25)
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(100).withY(200), false)
                .withComponent(TestHealthComponentWithBuilder, b => b.withMax(100).withCurrent(100), true)
                .build();

            expect(entityType.loadOrder).to.equal(25);
            expect(entityType.components).to.have.lengthOf(2);
        });
    });

    describe('getComponentConfig', () => {
        it('should return component config for registered component', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(10).withY(20), false)
                .build();

            const config = entityType.getComponentConfig(TestPositionComponentWithBuilder);
            expect(config).to.not.be.undefined;
            expect(config!.componentClass).to.equal(TestPositionComponentWithBuilder);
            expect(config!.inherit).to.be.false;
        });

        it('should return undefined for unregistered component', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(10).withY(20))
                .build();

            const config = entityType.getComponentConfig(TestVelocityComponentWithBuilder);
            expect(config).to.be.undefined;
        });
    });

    describe('hasComponent', () => {
        it('should return true for registered component', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0))
                .build();

            expect(entityType.hasComponent(TestPositionComponentWithBuilder)).to.be.true;
        });

        it('should return false for unregistered component', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0))
                .build();

            expect(entityType.hasComponent(TestVelocityComponentWithBuilder)).to.be.false;
        });
    });

    describe('getRequiredOverrides', () => {
        it('should return empty array when all components are inherited', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), true)
                .withComponent(TestAppearanceComponentWithBuilder, b => b.withShape('rect'), true)
                .build();

            expect(entityType.getRequiredOverrides()).to.have.lengthOf(0);
        });

        it('should return components with inherit: false', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), false)
                .withComponent(TestAppearanceComponentWithBuilder, b => b.withShape('rect'), true)
                .withComponent(TestHealthComponentWithBuilder, b => b.withMax(100), false)
                .build();

            const required = entityType.getRequiredOverrides();
            expect(required).to.have.lengthOf(2);
            expect(required).to.include(TestPositionComponentWithBuilder);
            expect(required).to.include(TestHealthComponentWithBuilder);
        });
    });

    describe('defaults function', () => {
        it('should apply defaults to builder and produce correct component', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(
                    TestPositionComponentWithBuilder,
                    b => b.withX(42).withY(84)
                )
                .build();

            const config = entityType.getComponentConfig(TestPositionComponentWithBuilder)!;
            
            // Create a builder and apply defaults
            const builder = TestPositionComponentWithBuilder.Builder.create();
            const configuredBuilder = config.defaults(builder);
            const component = configuredBuilder.build();

            expect(component.x).to.equal(42);
            expect(component.y).to.equal(84);
        });
    });

    describe('edge cases', () => {
        it('should build EntityType with no components (empty)', () => {
            const typeName = uniqueName('EmptyEntity');
            const entityType = EntityType.Builder.create()
                .withTypeName(typeName)
                .build();

            expect(entityType.typeName).to.equal(typeName);
            expect(entityType.components).to.have.lengthOf(0);
            expect(entityType.getRequiredOverrides()).to.have.lengthOf(0);
        });

        it('should allow adding same component type twice (no validation)', () => {
            // Note: This is technically allowed at the EntityType level,
            // but would result in duplicate components in the created entity.
            // This tests current behavior; future versions may want to prevent this.
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('DuplicateTest'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(1).withY(1), true)
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(2).withY(2), true)
                .build();

            expect(entityType.components).to.have.lengthOf(2);
            expect(entityType.components[0].componentClass).to.equal(TestPositionComponentWithBuilder);
            expect(entityType.components[1].componentClass).to.equal(TestPositionComponentWithBuilder);
        });

        it('should handle getComponentConfig with duplicate components (returns first match)', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('DuplicateTest'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(1).withY(1), true)
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(2).withY(2), false)
                .build();

            // getComponentConfig uses Array.find, so returns first match
            const config = entityType.getComponentConfig(TestPositionComponentWithBuilder);
            expect(config).to.not.be.undefined;
            expect(config!.inherit).to.be.true; // First one has inherit: true
        });
    });
});
