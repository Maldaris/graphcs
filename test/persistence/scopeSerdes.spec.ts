import 'reflect-metadata';
import { describe, it, beforeEach, afterEach } from 'mocha';
import { expect } from 'chai';
import { World } from '../../src/core/World';
import { Entity } from '../../src/core/Entity';
import {
    serializeScopeComponents,
    hydrateScopeComponents,
} from '../../src/persistence/scopeSerdes';
import { TestHealthComponent } from './fixtures/PersistenceFixtures';
import { ScopeBoundaryComponent } from '../../src/components/ScopeBoundary';

describe('scopeSerdes', () => {
    let world: World;

    beforeEach(() => {
        world = new World();
    });

    describe('serializeScopeComponents', () => {
        it('serializes @Networked components on a scope entity', () => {
            const mapScope = world.createScopeEntity(world.getRoot());
            mapScope.addComponent(new TestHealthComponent(75, 100));

            const serialized = serializeScopeComponents(mapScope);

            expect(serialized).to.have.length(2);
            expect(serialized.some((c) => c.type === 'TestHealthComponent')).to.be.true;
            expect(serialized.some((c) => c.type === 'ScopeBoundaryComponent')).to.be.true;
        });

        it('includes ScopeBoundaryComponent on newly created scope entities', () => {
            const mapScope = world.createScopeEntity(world.getRoot());
            const serialized = serializeScopeComponents(mapScope);

            expect(serialized).to.have.length(1);
            expect(serialized[0].type).to.equal('ScopeBoundaryComponent');
        });
    });

    describe('hydrateScopeComponents', () => {
        it('restores components on the scope entity', () => {
            const mapScope = world.createScopeEntity(world.getRoot());

            hydrateScopeComponents(mapScope, [
                { type: 'TestHealthComponent', current: 42, max: 50 },
            ]);

            const health = mapScope.getComponent(TestHealthComponent);
            expect(health).to.exist;
            expect(health!.current).to.equal(42);
            expect(health!.max).to.equal(50);
        });

        it('replaces existing component of the same type', () => {
            const mapScope = world.createScopeEntity(world.getRoot());
            mapScope.addComponent(new TestHealthComponent(10, 10));

            hydrateScopeComponents(mapScope, [
                { type: 'TestHealthComponent', current: 99, max: 100 },
            ]);

            const health = mapScope.getComponent(TestHealthComponent);
            expect(health!.current).to.equal(99);
        });

        it('is a no-op for empty component list', () => {
            const mapScope = world.createScopeEntity(world.getRoot());
            hydrateScopeComponents(mapScope, []);
            expect(mapScope.components.size).to.equal(1);
            expect(mapScope.hasComponent(ScopeBoundaryComponent)).to.be.true;
        });
    });

    describe('round-trip', () => {
        it('preserves component data through serialize and hydrate', () => {
            const source = world.createScopeEntity(world.getRoot());
            source.addComponent(new TestHealthComponent(33, 88));

            const target = world.createScopeEntity(world.getRoot());
            hydrateScopeComponents(target, serializeScopeComponents(source));

            const health = target.getComponent(TestHealthComponent);
            expect(health!.current).to.equal(33);
            expect(health!.max).to.equal(88);
        });
    });
});
