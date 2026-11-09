import 'reflect-metadata';
import { describe, it, beforeEach, afterEach } from 'mocha';
import { expect } from 'chai';
import { MapDatabase, BetterSqliteDriver } from '../../src/persistence';
import { MapBounds } from '../../src/persistence/types';

describe('MapDatabase', () => {
    let db: MapDatabase;
    
    beforeEach(() => {
        // Create in-memory database for each test
        const driver = new BetterSqliteDriver(':memory:', { memory: true });
        db = new MapDatabase(driver);
    });
    
    afterEach(() => {
        db.close();
    });
    
    describe('Schema Management', () => {
        it('should create schema on initialization', () => {
            // Schema should be created automatically in constructor
            // Verify by inserting a map
            const bounds: MapBounds = { x: 0, y: 0, width: 100, height: 100 };
            db.createMap({ id: 'test-map', name: 'Test', bounds });
            
            const map = db.getMap('test-map');
            expect(map).to.not.be.undefined;
            expect(map!.name).to.equal('Test');
        });
        
        it('should handle multiple database instances', () => {
            const driver2 = new BetterSqliteDriver(':memory:', { memory: true });
            const db2 = new MapDatabase(driver2);
            
            db.createMap({ id: 'map-1', name: 'Map 1', bounds: { x: 0, y: 0, width: 100, height: 100 } });
            db2.createMap({ id: 'map-2', name: 'Map 2', bounds: { x: 0, y: 0, width: 200, height: 200 } });
            
            expect(db.getMap('map-1')).to.not.be.undefined;
            expect(db.getMap('map-2')).to.be.undefined;
            
            expect(db2.getMap('map-1')).to.be.undefined;
            expect(db2.getMap('map-2')).to.not.be.undefined;
            
            db2.close();
        });
    });
    
    describe('Map CRUD Operations', () => {
        it('should create and retrieve a map', () => {
            const bounds: MapBounds = { x: 10, y: 20, width: 500, height: 600 };
            db.createMap({
                id: 'game-map-1',
                name: 'First Level',
                bounds,
                metadata: { author: 'TestUser', description: 'A test map' }
            });
            
            const map = db.getMap('game-map-1');
            expect(map).to.not.be.undefined;
            expect(map!.id).to.equal('game-map-1');
            expect(map!.name).to.equal('First Level');
            expect(map!.version).to.equal(1);
            expect(map!.bounds).to.deep.equal(bounds);
            expect(map!.metadata).to.deep.equal({ author: 'TestUser', description: 'A test map' });
        });
        
        it('should return undefined for non-existent map', () => {
            const map = db.getMap('non-existent');
            expect(map).to.be.undefined;
        });
        
        it('should get all maps', () => {
            db.createMap({ id: 'map-a', name: 'Alpha', bounds: { x: 0, y: 0, width: 100, height: 100 } });
            db.createMap({ id: 'map-b', name: 'Beta', bounds: { x: 0, y: 0, width: 200, height: 200 } });
            db.createMap({ id: 'map-c', name: 'Gamma', bounds: { x: 0, y: 0, width: 300, height: 300 } });
            
            const maps = db.getAllMaps();
            expect(maps).to.have.length(3);
            // Should be sorted by name
            expect(maps[0].name).to.equal('Alpha');
            expect(maps[1].name).to.equal('Beta');
            expect(maps[2].name).to.equal('Gamma');
        });
        
        it('should update a map', () => {
            db.createMap({ id: 'map-1', name: 'Original', bounds: { x: 0, y: 0, width: 100, height: 100 } });
            
            db.updateMap('map-1', { 
                name: 'Updated Name',
                bounds: { x: 10, y: 10, width: 200, height: 200 }
            });
            
            const map = db.getMap('map-1');
            expect(map!.name).to.equal('Updated Name');
            expect(map!.bounds).to.deep.equal({ x: 10, y: 10, width: 200, height: 200 });
            expect(map!.version).to.equal(2); // Version should increment
        });
        
        it('should delete a map', () => {
            db.createMap({ id: 'map-to-delete', name: 'Temp', bounds: { x: 0, y: 0, width: 100, height: 100 } });
            expect(db.mapExists('map-to-delete')).to.be.true;
            
            db.deleteMap('map-to-delete');
            expect(db.mapExists('map-to-delete')).to.be.false;
        });
        
        it('should check if map exists', () => {
            expect(db.mapExists('no-map')).to.be.false;
            
            db.createMap({ id: 'yes-map', name: 'Exists', bounds: { x: 0, y: 0, width: 100, height: 100 } });
            expect(db.mapExists('yes-map')).to.be.true;
        });
    });
    
    describe('Entity CRUD Operations', () => {
        beforeEach(() => {
            db.createMap({ id: 'test-map', name: 'Test', bounds: { x: 0, y: 0, width: 1000, height: 1000 } });
        });
        
        it('should insert and retrieve an entity', () => {
            db.upsertEntity({
                id: 'entity-1',
                parentId: null,
                entityType: 'TestEntity',
                overrides: '[]',
                posX: 50,
                posY: 100
            });
            db.linkEntityToMap('test-map', 'entity-1');
            
            const entity = db.getEntity('entity-1');
            expect(entity).to.not.be.undefined;
            expect(entity!.id).to.equal('entity-1');
            expect(entity!.entity_type).to.equal('TestEntity');
            expect(entity!.pos_x).to.equal(50);
            expect(entity!.pos_y).to.equal(100);
        });
        
        it('should update an existing entity via upsert', () => {
            db.upsertEntity({
                id: 'entity-1',
                parentId: null,
                entityType: 'TestEntity',
                overrides: '[]'
            });
            
            db.upsertEntity({
                id: 'entity-1',
                parentId: 'parent-1',
                entityType: 'UpdatedType',
                overrides: '[{"type": "TestComponent"}]',
                posX: 200,
                posY: 300
            });
            
            const entity = db.getEntity('entity-1');
            expect(entity!.parent_id).to.equal('parent-1');
            expect(entity!.entity_type).to.equal('UpdatedType');
            expect(entity!.overrides).to.equal('[{"type": "TestComponent"}]');
            expect(entity!.pos_x).to.equal(200);
            expect(entity!.pos_y).to.equal(300);
        });
        
        it('should get entities for a map', () => {
            db.upsertEntity({ id: 'e1', parentId: null, entityType: 'Type1', overrides: '[]' });
            db.upsertEntity({ id: 'e2', parentId: null, entityType: 'Type2', overrides: '[]' });
            db.upsertEntity({ id: 'e3', parentId: null, entityType: 'Type1', overrides: '[]' });
            
            db.linkEntityToMap('test-map', 'e1');
            db.linkEntityToMap('test-map', 'e2');
            // e3 not linked to this map
            
            const entities = db.getEntitiesForMap('test-map');
            expect(entities).to.have.length(2);
            expect(entities.map(e => e.id)).to.include.members(['e1', 'e2']);
        });
        
        it('should get entities by type for a map', () => {
            db.upsertEntity({ id: 'e1', parentId: null, entityType: 'TypeA', overrides: '[]' });
            db.upsertEntity({ id: 'e2', parentId: null, entityType: 'TypeB', overrides: '[]' });
            db.upsertEntity({ id: 'e3', parentId: null, entityType: 'TypeA', overrides: '[]' });
            
            db.linkEntityToMap('test-map', 'e1');
            db.linkEntityToMap('test-map', 'e2');
            db.linkEntityToMap('test-map', 'e3');
            
            const typeAEntities = db.getEntitiesByType('test-map', 'TypeA');
            expect(typeAEntities).to.have.length(2);
            expect(typeAEntities.map(e => e.id)).to.include.members(['e1', 'e3']);
        });
        
        it('should get entities in bounds', () => {
            db.upsertEntity({ id: 'e1', parentId: null, entityType: 'T', overrides: '[]', posX: 50, posY: 50 });
            db.upsertEntity({ id: 'e2', parentId: null, entityType: 'T', overrides: '[]', posX: 150, posY: 150 });
            db.upsertEntity({ id: 'e3', parentId: null, entityType: 'T', overrides: '[]', posX: 250, posY: 250 });
            db.upsertEntity({ id: 'e4', parentId: null, entityType: 'T', overrides: '[]' }); // No position
            
            db.linkEntityToMap('test-map', 'e1');
            db.linkEntityToMap('test-map', 'e2');
            db.linkEntityToMap('test-map', 'e3');
            db.linkEntityToMap('test-map', 'e4');
            
            // Query bounds: x=0-200, y=0-200
            const inBounds = db.getEntitiesInBounds('test-map', 0, 0, 200, 200);
            expect(inBounds).to.have.length(2);
            expect(inBounds.map(e => e.id)).to.include.members(['e1', 'e2']);
        });
        
        it('should delete an entity', () => {
            db.upsertEntity({ id: 'to-delete', parentId: null, entityType: 'T', overrides: '[]' });
            db.linkEntityToMap('test-map', 'to-delete');
            
            expect(db.getEntity('to-delete')).to.not.be.undefined;
            
            db.deleteEntity('to-delete');
            expect(db.getEntity('to-delete')).to.be.undefined;
        });
        
        it('should delete all entities for a map', () => {
            db.upsertEntity({ id: 'e1', parentId: null, entityType: 'T', overrides: '[]' });
            db.upsertEntity({ id: 'e2', parentId: null, entityType: 'T', overrides: '[]' });
            
            db.linkEntityToMap('test-map', 'e1');
            db.linkEntityToMap('test-map', 'e2');
            
            expect(db.getEntitiesForMap('test-map')).to.have.length(2);
            
            db.deleteEntitiesForMap('test-map');
            
            expect(db.getEntitiesForMap('test-map')).to.have.length(0);
            expect(db.getEntity('e1')).to.be.undefined;
            expect(db.getEntity('e2')).to.be.undefined;
        });
    });
    
    describe('Map-Entity Cascade Delete', () => {
        it('should delete entities when map is deleted', () => {
            db.createMap({ id: 'cascade-map', name: 'Cascade', bounds: { x: 0, y: 0, width: 100, height: 100 } });
            
            db.upsertEntity({ id: 'cascade-e1', parentId: null, entityType: 'T', overrides: '[]' });
            db.upsertEntity({ id: 'cascade-e2', parentId: null, entityType: 'T', overrides: '[]' });
            db.linkEntityToMap('cascade-map', 'cascade-e1');
            db.linkEntityToMap('cascade-map', 'cascade-e2');
            
            db.deleteMap('cascade-map');
            
            // Entities should be deleted too
            expect(db.getEntity('cascade-e1')).to.be.undefined;
            expect(db.getEntity('cascade-e2')).to.be.undefined;
        });
    });
});

