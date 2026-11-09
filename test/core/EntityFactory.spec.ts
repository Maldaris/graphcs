import { describe, it } from 'mocha';
import { expect } from 'chai';
import { EntityType } from '@src/core/EntityType';
import { EntityFactory, EntityInstanceBuilder } from '@src/core/EntityFactory';
import {
    TestPositionComponentWithBuilder,
    TestAppearanceComponentWithBuilder,
    TestVelocityComponentWithBuilder,
    TestHealthComponentWithBuilder,
} from '../fixtures';

let testCounter = 0;
function uniqueName(base: string): string {
    return `${base}_EF_${++testCounter}`;
}

describe('EntityFactory', () => {
    describe('create', () => {
        it('should create an Entity with all default components', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(10).withY(20), true)
                .withComponent(TestAppearanceComponentWithBuilder, b => b.withShape('circle').withColor('#FF0000'), true)
                .register();

            const entity = EntityFactory.create(entityType);

            expect(entity).to.not.be.undefined;
            expect(entity.prefabType).to.equal(entityType);
            expect(entity.isPrefab(entityType)).to.be.true;

            const position = entity.getComponent(TestPositionComponentWithBuilder);
            expect(position).to.not.be.undefined;
            expect(position!.x).to.equal(10);
            expect(position!.y).to.equal(20);

            const appearance = entity.getComponent(TestAppearanceComponentWithBuilder);
            expect(appearance).to.not.be.undefined;
            expect(appearance!.shape).to.equal('circle');
            expect(appearance!.color).to.equal('#FF0000');
        });

        it('should throw error for unregistered EntityType token', () => {
            const unregistered = EntityType.Builder.create()
                .withTypeName('NonExistent_EF_Never')
                .build();
            expect(() => {
                EntityFactory.create(unregistered);
            }).to.throw("EntityType 'NonExistent_EF_Never' is not registered");
        });

        it('should apply overrides correctly', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), true)
                .register();

            const entity = EntityFactory.create(entityType, b => b
                .override(TestPositionComponentWithBuilder, p => p.withX(100).withY(200))
            );

            const position = entity.getComponent(TestPositionComponentWithBuilder);
            expect(position!.x).to.equal(100);
            expect(position!.y).to.equal(200);
        });

        it('should use custom entity ID via withId', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), true)
                .register();

            const entity = EntityFactory.create(entityType, b => b.withId('custom-id-123'));

            expect(entity.id).to.equal('custom-id-123');
        });

        it('should generate entity ID if not provided', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), true)
                .register();

            const entity = EntityFactory.create(entityType);

            expect(entity.id).to.be.a('string');
            expect(entity.id.length).to.be.greaterThan(0);
        });

        it('should throw error when required component is not overridden', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('Player'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), false)
                .withComponent(TestAppearanceComponentWithBuilder, b => b.withShape('rect'), true)
                .register();

            expect(() => {
                EntityFactory.create(entityType);
            }).to.throw("requires overrides for: TestPositionComponentWithBuilder");
        });

        it('should succeed when all required components are overridden', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('Player'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), false)
                .withComponent(TestHealthComponentWithBuilder, b => b.withMax(100), false)
                .withComponent(TestAppearanceComponentWithBuilder, b => b.withShape('rect'), true)
                .register();

            const entity = EntityFactory.create(entityType, b => b
                .override(TestPositionComponentWithBuilder, p => p.withX(50).withY(50))
                .override(TestHealthComponentWithBuilder, h => h.withCurrent(75).withMax(100))
            );

            const position = entity.getComponent(TestPositionComponentWithBuilder);
            expect(position!.x).to.equal(50);

            const health = entity.getComponent(TestHealthComponentWithBuilder);
            expect(health!.current).to.equal(75);
            expect(health!.max).to.equal(100);
        });

        it('should combine defaults and overrides correctly', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestAppearanceComponentWithBuilder, b => b.withShape('rect').withColor('#000').withSize(32), true)
                .register();

            const entity = EntityFactory.create(entityType, b => b
                .override(TestAppearanceComponentWithBuilder, a => a.withColor('#FF0000'))
            );

            const appearance = entity.getComponent(TestAppearanceComponentWithBuilder);
            expect(appearance!.shape).to.equal('rect');
            expect(appearance!.color).to.equal('#FF0000');
            expect(appearance!.size).to.equal(32);
        });
    });

    describe('createComponents', () => {
        it('should return array of built components', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(10).withY(20), true)
                .withComponent(TestVelocityComponentWithBuilder, b => b.withVx(1).withVy(2), true)
                .register();

            const components = EntityFactory.createComponents(entityType);

            expect(components).to.have.lengthOf(2);
            expect(components[0]).to.be.instanceOf(TestPositionComponentWithBuilder);
            expect(components[1]).to.be.instanceOf(TestVelocityComponentWithBuilder);
        });

        it('should apply overrides to components', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), true)
                .register();

            const components = EntityFactory.createComponents(entityType, b => b
                .override(TestPositionComponentWithBuilder, p => p.withX(99).withY(88))
            );

            const position = components[0] as TestPositionComponentWithBuilder;
            expect(position.x).to.equal(99);
            expect(position.y).to.equal(88);
        });

        it('should throw error for unregistered EntityType token', () => {
            const unregistered = EntityType.Builder.create()
                .withTypeName('NonExistent_EF_Never2')
                .build();
            expect(() => {
                EntityFactory.createComponents(unregistered);
            }).to.throw("EntityType 'NonExistent_EF_Never2' is not registered");
        });
    });

    describe('builder', () => {
        it('should return an EntityInstanceBuilder', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), true)
                .register();

            const builder = EntityFactory.builder(entityType);

            expect(builder).to.be.instanceOf(EntityInstanceBuilder);
        });

        it('should throw error for unregistered EntityType token', () => {
            const unregistered = EntityType.Builder.create()
                .withTypeName('NonExistent_EF_Never3')
                .build();
            expect(() => {
                EntityFactory.builder(unregistered);
            }).to.throw("EntityType 'NonExistent_EF_Never3' is not registered");
        });

        it('should allow building entity through returned builder', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(5).withY(10), true)
                .register();

            const entity = EntityFactory.builder(entityType)
                .withId('my-entity')
                .override(TestPositionComponentWithBuilder, p => p.withX(15))
                .build();

            expect(entity.id).to.equal('my-entity');
            expect(entity.prefabType).to.equal(entityType);
            const position = entity.getComponent(TestPositionComponentWithBuilder);
            expect(position!.x).to.equal(15);
            expect(position!.y).to.equal(10);
        });
    });

    describe('EntityInstanceBuilder', () => {
        it('should track overrides with hasOverride', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), true)
                .withComponent(TestAppearanceComponentWithBuilder, b => b.withShape('rect'), true)
                .register();

            const builder = EntityFactory.builder(entityType)
                .override(TestPositionComponentWithBuilder, p => p.withX(10));

            expect(builder.hasOverride(TestPositionComponentWithBuilder)).to.be.true;
            expect(builder.hasOverride(TestAppearanceComponentWithBuilder)).to.be.false;
        });

        it('should provide entity ID via getEntityId', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), true)
                .register();

            const builder = EntityFactory.builder(entityType).withId('test-id');
            expect(builder.getEntityId()).to.equal('test-id');
        });

        it('should generate entity ID if not set', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), true)
                .register();

            const builder = EntityFactory.builder(entityType);
            const id = builder.getEntityId();

            expect(id).to.be.a('string');
            expect(id.length).to.be.greaterThan(0);
        });

        it('should chain override calls', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), false)
                .withComponent(TestAppearanceComponentWithBuilder, b => b.withShape('rect'), false)
                .withComponent(TestVelocityComponentWithBuilder, b => b.withVx(0).withVy(0), true)
                .register();

            const entity = EntityFactory.builder(entityType)
                .withId('chain-test')
                .override(TestPositionComponentWithBuilder, p => p.withX(1).withY(2))
                .override(TestAppearanceComponentWithBuilder, a => a.withShape('circle').withColor('#FFF'))
                .build();

            expect(entity.id).to.equal('chain-test');

            const position = entity.getComponent(TestPositionComponentWithBuilder);
            expect(position!.x).to.equal(1);
            expect(position!.y).to.equal(2);

            const appearance = entity.getComponent(TestAppearanceComponentWithBuilder);
            expect(appearance!.shape).to.equal('circle');
            expect(appearance!.color).to.equal('#FFF');

            const velocity = entity.getComponent(TestVelocityComponentWithBuilder);
            expect(velocity!.vx).to.equal(0);
            expect(velocity!.vy).to.equal(0);
        });
    });

    describe('integration with Entity', () => {
        it('should create entities with proper component type names', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), true)
                .register();

            const entity = EntityFactory.create(entityType);
            const position = entity.getComponent(TestPositionComponentWithBuilder);

            expect(position!.type).to.equal('TestPositionComponentWithBuilder');
        });

        it('should allow hasComponent checks on created entities', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), true)
                .withComponent(TestAppearanceComponentWithBuilder, b => b.withShape('rect'), true)
                .register();

            const entity = EntityFactory.create(entityType);

            expect(entity.hasComponent(TestPositionComponentWithBuilder)).to.be.true;
            expect(entity.hasComponent(TestAppearanceComponentWithBuilder)).to.be.true;
            expect(entity.hasComponent(TestVelocityComponentWithBuilder)).to.be.false;
        });
    });

    describe('edge cases', () => {
        it('should throw error when component has no Builder', () => {
            class ComponentWithoutBuilder {
                static readonly dirtyFlag = 1;
                type = 'ComponentWithoutBuilder';
            }

            const badType = EntityType.Builder.create()
                .withTypeName(uniqueName('BadEntity'))
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                .withComponent(ComponentWithoutBuilder as any, b => b, true)
                .register();

            expect(() => {
                EntityFactory.create(badType);
            }).to.throw("does not have a valid Builder with create() method");
        });

        it('should throw error when Builder has no build() method', () => {
            class ComponentWithBadBuilder {
                static readonly dirtyFlag = 1;
                type = 'ComponentWithBadBuilder';
                static Builder = {
                    create() { return {}; }
                };
            }

            const badType = EntityType.Builder.create()
                .withTypeName(uniqueName('BadBuilderEntity'))
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                .withComponent(ComponentWithBadBuilder as any, b => b, true)
                .register();

            expect(() => {
                EntityFactory.create(badType);
            }).to.throw("does not have a build() method");
        });

        it('should throw error for buildComponents() when required override missing', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('RequiredOverrideEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), false)
                .register();

            expect(() => {
                EntityFactory.createComponents(entityType);
            }).to.throw("requires overrides for: TestPositionComponentWithBuilder");
        });

        it('should create entity from EntityType with no components', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('EmptyEntity'))
                .register();

            const entity = EntityFactory.create(entityType);

            expect(entity).to.not.be.undefined;
            expect(entity.id).to.be.a('string');
            expect(entity.prefabType).to.equal(entityType);
        });

        it('getEntityId should return same ID on multiple calls', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('TestEntity'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), true)
                .register();

            const builder = EntityFactory.builder(entityType);

            const id1 = builder.getEntityId();
            const id2 = builder.getEntityId();
            const id3 = builder.getEntityId();

            expect(id1).to.equal(id2);
            expect(id2).to.equal(id3);
        });
    });
});
