import { describe, it } from 'mocha';
import { expect } from 'chai';
import { EntityType } from '@src/core/EntityType';
import { EntityTypeRegistry } from '@src/core/EntityTypeRegistry';
import { EntityFactory } from '@src/core/EntityFactory';
import {
    TestPositionComponentWithBuilder,
    TestAppearanceComponentWithBuilder,
    TestVelocityComponentWithBuilder,
    TestHealthComponentWithBuilder,
} from '../fixtures';

let testCounter = 0;
function uniqueName(base: string): string {
    return `${base}_EFI_${++testCounter}`;
}

/**
 * Integration tests that simulate real-world EntityType usage patterns
 * similar to proof-of-concept Player.ts and Box.ts definitions.
 */
describe('EntityFactory Integration', () => {
    describe('Player-like EntityType pattern', () => {
        function registerPlayerType(): EntityType {
            return EntityType.Builder.create()
                .withTypeName(uniqueName('Player'))
                .withLoadOrder(50)
                .withComponent(
                    TestPositionComponentWithBuilder,
                    b => b.withX(0).withY(0),
                    false
                )
                .withComponent(
                    TestAppearanceComponentWithBuilder,
                    b => b.withShape('rectangle').withSize(32).withColor('#FFFFFF'),
                    false
                )
                .withComponent(
                    TestVelocityComponentWithBuilder,
                    b => b.withVx(0).withVy(0),
                    true
                )
                .withComponent(
                    TestHealthComponentWithBuilder,
                    b => b.withCurrent(100).withMax(100),
                    true
                )
                .register();
        }

        it('should register Player EntityType correctly', () => {
            const playerType = registerPlayerType();

            expect(playerType).to.not.be.undefined;
            expect(playerType.loadOrder).to.equal(50);
            expect(playerType.components).to.have.lengthOf(4);
            expect(EntityTypeRegistry.get(playerType)).to.equal(playerType);
        });

        it('should identify required overrides correctly', () => {
            const playerType = registerPlayerType();
            const required = playerType.getRequiredOverrides();

            expect(required).to.have.lengthOf(2);
            expect(required).to.include(TestPositionComponentWithBuilder);
            expect(required).to.include(TestAppearanceComponentWithBuilder);
            expect(required).to.not.include(TestVelocityComponentWithBuilder);
            expect(required).to.not.include(TestHealthComponentWithBuilder);
        });

        it('should throw when creating Player without required overrides', () => {
            const playerType = registerPlayerType();
            expect(() => {
                EntityFactory.create(playerType);
            }).to.throw('requires overrides for');
        });

        it('should throw when only some required overrides provided', () => {
            const playerType = registerPlayerType();
            expect(() => {
                EntityFactory.create(playerType, b => b
                    .override(TestPositionComponentWithBuilder, p => p.withX(100).withY(200))
                );
            }).to.throw('TestAppearanceComponentWithBuilder');
        });

        it('should create Player with all required overrides', () => {
            const playerType = registerPlayerType();
            const entity = EntityFactory.create(playerType, b => b
                .withId('player-123')
                .override(TestPositionComponentWithBuilder, p => p.withX(100).withY(200))
                .override(TestAppearanceComponentWithBuilder, a => a.withColor('#FF0000'))
            );

            expect(entity.id).to.equal('player-123');
            expect(entity.isPrefab(playerType)).to.be.true;

            const position = entity.getComponent(TestPositionComponentWithBuilder);
            expect(position!.x).to.equal(100);
            expect(position!.y).to.equal(200);

            const appearance = entity.getComponent(TestAppearanceComponentWithBuilder);
            expect(appearance!.color).to.equal('#FF0000');
            expect(appearance!.shape).to.equal('rectangle');
            expect(appearance!.size).to.equal(32);

            const velocity = entity.getComponent(TestVelocityComponentWithBuilder);
            expect(velocity!.vx).to.equal(0);
            expect(velocity!.vy).to.equal(0);

            const health = entity.getComponent(TestHealthComponentWithBuilder);
            expect(health!.current).to.equal(100);
            expect(health!.max).to.equal(100);
        });

        it('should allow overriding inherited components as well', () => {
            const playerType = registerPlayerType();
            const entity = EntityFactory.create(playerType, b => b
                .override(TestPositionComponentWithBuilder, p => p.withX(50).withY(50))
                .override(TestAppearanceComponentWithBuilder, a => a.withColor('#00FF00'))
                .override(TestHealthComponentWithBuilder, h => h.withCurrent(50).withMax(200))
            );

            const health = entity.getComponent(TestHealthComponentWithBuilder);
            expect(health!.current).to.equal(50);
            expect(health!.max).to.equal(200);
        });
    });

    describe('Box-like EntityType pattern', () => {
        function registerBoxType(): EntityType {
            return EntityType.Builder.create()
                .withTypeName(uniqueName('Box'))
                .withLoadOrder(50)
                .withComponent(
                    TestPositionComponentWithBuilder,
                    b => b.withX(0).withY(0),
                    false
                )
                .withComponent(
                    TestAppearanceComponentWithBuilder,
                    b => b.withShape('rectangle').withSize(50).withColor('#808080'),
                    false
                )
                .register();
        }

        it('should register Box EntityType correctly', () => {
            const boxType = registerBoxType();

            expect(boxType).to.not.be.undefined;
            expect(boxType.components).to.have.lengthOf(2);
            expect(boxType.getRequiredOverrides()).to.have.lengthOf(2);
        });

        it('should create Box with required overrides', () => {
            const boxType = registerBoxType();
            const entity = EntityFactory.create(boxType, b => b
                .override(TestPositionComponentWithBuilder, p => p.withX(300).withY(400))
                .override(TestAppearanceComponentWithBuilder, a => a.withColor('#FFFF00').withSize(60))
            );

            expect(entity.isPrefab(boxType)).to.be.true;

            const position = entity.getComponent(TestPositionComponentWithBuilder);
            expect(position!.x).to.equal(300);
            expect(position!.y).to.equal(400);

            const appearance = entity.getComponent(TestAppearanceComponentWithBuilder);
            expect(appearance!.color).to.equal('#FFFF00');
            expect(appearance!.size).to.equal(60);
            expect(appearance!.shape).to.equal('rectangle');
        });
    });

    describe('createComponents for OperationFactory usage', () => {
        it('should return array of components for OperationFactory.createEntity', () => {
            const boxType = EntityType.Builder.create()
                .withTypeName(uniqueName('Box'))
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), false)
                .withComponent(TestAppearanceComponentWithBuilder, b => b.withShape('rectangle'), false)
                .register();

            const components = EntityFactory.createComponents(boxType, b => b
                .override(TestPositionComponentWithBuilder, p => p.withX(10).withY(20))
                .override(TestAppearanceComponentWithBuilder, a => a.withColor('#000'))
            );

            expect(components).to.be.an('array');
            expect(components).to.have.lengthOf(2);

            const position = components.find(c => c instanceof TestPositionComponentWithBuilder) as TestPositionComponentWithBuilder;
            expect(position.x).to.equal(10);
            expect(position.y).to.equal(20);
        });
    });

    describe('Multiple EntityTypes registered together', () => {
        it('should register all entity types', () => {
            const countBefore = EntityTypeRegistry.count;

            const playerType = EntityType.Builder.create()
                .withTypeName(uniqueName('Player'))
                .withLoadOrder(50)
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), false)
                .register();

            const boxType = EntityType.Builder.create()
                .withTypeName(uniqueName('Box'))
                .withLoadOrder(50)
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), false)
                .register();

            const projectileType = EntityType.Builder.create()
                .withTypeName(uniqueName('Projectile'))
                .withLoadOrder(60)
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), true)
                .withComponent(TestVelocityComponentWithBuilder, b => b.withVx(100).withVy(0), true)
                .register();

            expect(EntityTypeRegistry.count).to.equal(countBefore + 3);
            expect(EntityTypeRegistry.has(playerType)).to.be.true;
            expect(EntityTypeRegistry.has(boxType)).to.be.true;
            expect(EntityTypeRegistry.has(projectileType)).to.be.true;
        });

        it('should return EntityTypes by load order', () => {
            const typeLow = EntityType.Builder.create()
                .withTypeName(uniqueName('LowPriority'))
                .withLoadOrder(10)
                .register();

            const typeMid = EntityType.Builder.create()
                .withTypeName(uniqueName('MidPriority'))
                .withLoadOrder(50)
                .register();

            const typeHigh = EntityType.Builder.create()
                .withTypeName(uniqueName('HighPriority'))
                .withLoadOrder(90)
                .register();

            const sorted = EntityTypeRegistry.getByLoadOrder();

            const lowIdx = sorted.indexOf(typeLow);
            const midIdx = sorted.indexOf(typeMid);
            const highIdx = sorted.indexOf(typeHigh);

            expect(lowIdx).to.be.lessThan(midIdx);
            expect(midIdx).to.be.lessThan(highIdx);
        });

        it('should create instances of different types independently', () => {
            const playerType = EntityType.Builder.create()
                .withTypeName(uniqueName('Player'))
                .withLoadOrder(50)
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), false)
                .register();

            const boxType = EntityType.Builder.create()
                .withTypeName(uniqueName('Box'))
                .withLoadOrder(50)
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), false)
                .register();

            const projectileType = EntityType.Builder.create()
                .withTypeName(uniqueName('Projectile'))
                .withLoadOrder(60)
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), true)
                .withComponent(TestVelocityComponentWithBuilder, b => b.withVx(100).withVy(0), true)
                .register();

            const player = EntityFactory.create(playerType, b => b
                .override(TestPositionComponentWithBuilder, p => p.withX(0).withY(0))
            );

            const box = EntityFactory.create(boxType, b => b
                .override(TestPositionComponentWithBuilder, p => p.withX(100).withY(100))
            );

            const projectile = EntityFactory.create(projectileType);

            expect(player.isPrefab(playerType)).to.be.true;
            expect(box.isPrefab(boxType)).to.be.true;
            expect(projectile.isPrefab(projectileType)).to.be.true;
            expect(player.isPrefab(boxType)).to.be.false;

            expect(player.id).to.not.equal(box.id);
            expect(box.id).to.not.equal(projectile.id);

            const projVel = projectile.getComponent(TestVelocityComponentWithBuilder);
            expect(projVel!.vx).to.equal(100);
            expect(projVel!.vy).to.equal(0);
        });
    });
});
