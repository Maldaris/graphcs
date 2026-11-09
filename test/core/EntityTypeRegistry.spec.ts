import { describe, it } from 'mocha';
import { expect } from 'chai';
import { EntityType } from '@src/core/EntityType';
import { EntityTypeRegistry } from '@src/core/EntityTypeRegistry';
import {
    TestPositionComponentWithBuilder,
    TestAppearanceComponentWithBuilder,
} from '../fixtures';

// Helper to generate unique type names per test to avoid collisions
let testCounter = 0;
function uniqueName(base: string): string {
    return `${base}_ETR_${++testCounter}`;
}

describe('EntityTypeRegistry', () => {
    describe('register', () => {
        it('should register an EntityType', () => {
            const typeName = uniqueName('TestEntity');
            const entityType = EntityType.Builder.create()
                .withTypeName(typeName)
                .build();

            EntityTypeRegistry.register(entityType);

            expect(EntityTypeRegistry.has(entityType)).to.be.true;
        });

        it('should throw error when registering duplicate typeName', () => {
            const typeName = uniqueName('DuplicateTest');
            const entityType1 = EntityType.Builder.create()
                .withTypeName(typeName)
                .build();
            const entityType2 = EntityType.Builder.create()
                .withTypeName(typeName)
                .build();

            EntityTypeRegistry.register(entityType1);

            expect(() => {
                EntityTypeRegistry.register(entityType2);
            }).to.throw(`EntityType '${typeName}' is already registered`);
        });
    });

    describe('get', () => {
        it('should validate and return registered EntityType token', () => {
            const typeName = uniqueName('Player');
            const entityType = EntityType.Builder.create()
                .withTypeName(typeName)
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0))
                .register();

            expect(EntityTypeRegistry.get(entityType)).to.equal(entityType);
        });

        it('should throw for unregistered EntityType token', () => {
            const unregistered = EntityType.Builder.create()
                .withTypeName(uniqueName('Unregistered'))
                .build();
            expect(() => EntityTypeRegistry.get(unregistered)).to.throw('is not registered');
        });
    });

    describe('resolveByName', () => {
        it('should return registered EntityType by wire name', () => {
            const typeName = uniqueName('Player');
            const entityType = EntityType.Builder.create()
                .withTypeName(typeName)
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0))
                .register();

            expect(EntityTypeRegistry.resolveByName(typeName)).to.equal(entityType);
        });

        it('should return undefined for unknown typeName', () => {
            const retrieved = EntityTypeRegistry.resolveByName('NonExistent_ETR_Never');
            expect(retrieved).to.be.undefined;
        });
    });

    describe('has', () => {
        it('should return true for registered type', () => {
            const entityType = EntityType.Builder.create()
                .withTypeName(uniqueName('HasTest'))
                .register();

            expect(EntityTypeRegistry.has(entityType)).to.be.true;
        });

        it('should return false for unregistered type', () => {
            const unregistered = EntityType.Builder.create()
                .withTypeName(uniqueName('NonExistent_ETR_Never2'))
                .build();
            expect(EntityTypeRegistry.has(unregistered)).to.be.false;
        });
    });

    describe('getAll', () => {
        it('should include newly registered EntityTypes', () => {
            const countBefore = EntityTypeRegistry.count;
            
            const type1 = EntityType.Builder.create().withTypeName(uniqueName('GetAllType1')).build();
            const type2 = EntityType.Builder.create().withTypeName(uniqueName('GetAllType2')).build();
            const type3 = EntityType.Builder.create().withTypeName(uniqueName('GetAllType3')).build();

            EntityTypeRegistry.register(type1);
            EntityTypeRegistry.register(type2);
            EntityTypeRegistry.register(type3);

            const all = EntityTypeRegistry.getAll();
            expect(all).to.have.lengthOf(countBefore + 3);
            expect(all).to.include(type1);
            expect(all).to.include(type2);
            expect(all).to.include(type3);
        });
    });

    describe('getByLoadOrder', () => {
        it('should return EntityTypes sorted by loadOrder ascending', () => {
            const typeHigh = EntityType.Builder.create()
                .withTypeName(uniqueName('HighOrder'))
                .withLoadOrder(100)
                .build();
            const typeLow = EntityType.Builder.create()
                .withTypeName(uniqueName('LowOrder'))
                .withLoadOrder(10)
                .build();
            const typeMid = EntityType.Builder.create()
                .withTypeName(uniqueName('MidOrder'))
                .withLoadOrder(50)
                .build();

            EntityTypeRegistry.register(typeHigh);
            EntityTypeRegistry.register(typeLow);
            EntityTypeRegistry.register(typeMid);

            const sorted = EntityTypeRegistry.getByLoadOrder();
            
            // Find indices of our types in sorted array
            const lowIdx = sorted.indexOf(typeLow);
            const midIdx = sorted.indexOf(typeMid);
            const highIdx = sorted.indexOf(typeHigh);

            // All should be present
            expect(lowIdx).to.be.greaterThanOrEqual(0);
            expect(midIdx).to.be.greaterThanOrEqual(0);
            expect(highIdx).to.be.greaterThanOrEqual(0);

            // Low (10) should come before Mid (50) should come before High (100)
            expect(lowIdx).to.be.lessThan(midIdx);
            expect(midIdx).to.be.lessThan(highIdx);
        });

        it('should handle equal loadOrder values', () => {
            const type1 = EntityType.Builder.create()
                .withTypeName(uniqueName('EqualOrder1'))
                .withLoadOrder(50)
                .build();
            const type2 = EntityType.Builder.create()
                .withTypeName(uniqueName('EqualOrder2'))
                .withLoadOrder(50)
                .build();

            EntityTypeRegistry.register(type1);
            EntityTypeRegistry.register(type2);

            const sorted = EntityTypeRegistry.getByLoadOrder();
            // Both should be present
            expect(sorted).to.include(type1);
            expect(sorted).to.include(type2);
        });
    });

    describe('count', () => {
        it('should increase after registrations', () => {
            const countBefore = EntityTypeRegistry.count;

            EntityType.Builder.create().withTypeName(uniqueName('CountTest1')).register();
            expect(EntityTypeRegistry.count).to.equal(countBefore + 1);

            EntityType.Builder.create().withTypeName(uniqueName('CountTest2')).register();
            expect(EntityTypeRegistry.count).to.equal(countBefore + 2);
        });
    });

    describe('integration with EntityType.Builder.register()', () => {
        it('should register and return the EntityType', () => {
            const typeName = uniqueName('IntegrationPlayer');
            const entityType = EntityType.Builder.create()
                .withTypeName(typeName)
                .withComponent(TestPositionComponentWithBuilder, b => b.withX(0).withY(0), false)
                .withComponent(TestAppearanceComponentWithBuilder, b => b.withShape('rect'), true)
                .register();

            expect(EntityTypeRegistry.get(entityType)).to.equal(entityType);
            expect(entityType.components).to.have.lengthOf(2);
        });
    });
});
