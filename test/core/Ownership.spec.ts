import "reflect-metadata";
import { describe, it, beforeEach } from "mocha";
import { expect } from "chai";
import { Entity } from "../../src/core/Entity";
import { BaseComponent } from "../../src/core/Component";
import { DirtyFlag } from "../../src/core/DirtyFlag";
import { World } from "../../src/core/World";
import {
  WriteAuthority,
  ReadVisibility,
  OwnershipPresets,
} from "../../src/core/Ownership";
import {
  OperationFactory,
  OperationExecutor,
  SERVER_CONTEXT,
  createClientContext,
} from "../../src/core/SystemOperation";
import {
  getComponentOwnership,
  isComponentVisible,
  getVisibleComponents,
  filterEntitiesForRecipient,
  WhitelistChecker,
} from "../../src/core/OwnershipFilter";
import { ClientRefComponent } from "../../src/components/ClientRef";
import {
  Networked,
  NetworkField,
  AutoserdesBuilder,
  DeserializedData,
} from "../../src";

// Test components with different ownership configurations.
// @Networked() is required for getVisibleComponents / filterEntitiesForRecipient,
// which only consider components that can be sent over the network.
@Networked()
class ServerOwnedComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.METADATA;
  static readonly ownership = OwnershipPresets.SERVER_AUTHORITATIVE;

  @NetworkField()
  public value: number;

  constructor(value: number = 0) {
    super();
    this.value = value;
  }

  static Builder = class implements AutoserdesBuilder<ServerOwnedComponent> {
    _value = 0;

    static create() {
      return new this();
    }

    static fromData(data: DeserializedData) {
      return this.create().withValue(data.value as number);
    }

    withValue(value: number) {
      this._value = value;
      return this;
    }

    build() {
      return new ServerOwnedComponent(this._value);
    }
  };
}

@Networked()
class ClientOwnedComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.POSITION;
  static readonly ownership = OwnershipPresets.CLIENT_AUTHORITATIVE;

  @NetworkField()
  public value: number;

  constructor(value: number = 0) {
    super();
    this.value = value;
  }

  static Builder = class implements AutoserdesBuilder<ClientOwnedComponent> {
    _value = 0;

    static create() {
      return new this();
    }

    static fromData(data: DeserializedData) {
      return this.create().withValue(data.value as number);
    }

    withValue(value: number) {
      this._value = value;
      return this;
    }

    build() {
      return new ClientOwnedComponent(this._value);
    }
  };
}

@Networked()
class ClientPrivateComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.METADATA;
  static readonly ownership = OwnershipPresets.CLIENT_PRIVATE;

  @NetworkField()
  public secret: string;

  constructor(secret: string = "") {
    super();
    this.secret = secret;
  }

  static Builder = class implements AutoserdesBuilder<ClientPrivateComponent> {
    _secret = "";

    static create() {
      return new this();
    }

    static fromData(data: DeserializedData) {
      return this.create().withSecret(data.secret as string);
    }

    withSecret(secret: string) {
      this._secret = secret;
      return this;
    }

    build() {
      return new ClientPrivateComponent(this._secret);
    }
  };
}

@Networked()
class ServerPrivateComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.METADATA;
  static readonly ownership = OwnershipPresets.SERVER_PRIVATE;

  @NetworkField()
  public aiState: string;

  constructor(aiState: string = "") {
    super();
    this.aiState = aiState;
  }

  static Builder = class implements AutoserdesBuilder<ServerPrivateComponent> {
    _aiState = "";

    static create() {
      return new this();
    }

    static fromData(data: DeserializedData) {
      return this.create().withAiState(data.aiState as string);
    }

    withAiState(aiState: string) {
      this._aiState = aiState;
      return this;
    }

    build() {
      return new ServerPrivateComponent(this._aiState);
    }
  };
}

@Networked()
class AdminOnlyComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.METADATA;
  static readonly ownership = OwnershipPresets.ADMIN_ONLY;

  @NetworkField()
  public debugInfo: string;

  constructor(debugInfo: string = "") {
    super();
    this.debugInfo = debugInfo;
  }

  static Builder = class implements AutoserdesBuilder<AdminOnlyComponent> {
    _debugInfo = "";

    static create() {
      return new this();
    }

    static fromData(data: DeserializedData) {
      return this.create().withDebugInfo(data.debugInfo as string);
    }

    withDebugInfo(debugInfo: string) {
      this._debugInfo = debugInfo;
      return this;
    }

    build() {
      return new AdminOnlyComponent(this._debugInfo);
    }
  };
}

@Networked()
class PublicComponent extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.METADATA;
  static readonly ownership = OwnershipPresets.PUBLIC;

  @NetworkField()
  public data: string;

  constructor(data: string = "") {
    super();
    this.data = data;
  }

  static Builder = class implements AutoserdesBuilder<PublicComponent> {
    _data = "";

    static create() {
      return new this();
    }

    static fromData(data: DeserializedData) {
      return this.create().withData(data.data as string);
    }

    withData(data: string) {
      this._data = data;
      return this;
    }

    build() {
      return new PublicComponent(this._data);
    }
  };
}

describe("Ownership Model", () => {
  describe("OwnershipPresets", () => {
    it("SERVER_AUTHORITATIVE should be server write, all clients read", () => {
      expect(OwnershipPresets.SERVER_AUTHORITATIVE.write).to.equal(
        WriteAuthority.SERVER_ONLY
      );
      expect(OwnershipPresets.SERVER_AUTHORITATIVE.read).to.equal(
        ReadVisibility.ALL_CLIENTS
      );
    });

    it("CLIENT_AUTHORITATIVE should be client owner write, all clients read", () => {
      expect(OwnershipPresets.CLIENT_AUTHORITATIVE.write).to.equal(
        WriteAuthority.CLIENT_OWNER
      );
      expect(OwnershipPresets.CLIENT_AUTHORITATIVE.read).to.equal(
        ReadVisibility.ALL_CLIENTS
      );
    });

    it("CLIENT_PRIVATE should be client owner write, owner only read", () => {
      expect(OwnershipPresets.CLIENT_PRIVATE.write).to.equal(
        WriteAuthority.CLIENT_OWNER
      );
      expect(OwnershipPresets.CLIENT_PRIVATE.read).to.equal(
        ReadVisibility.OWNER_ONLY
      );
    });

    it("SERVER_PRIVATE should be server write, server only read", () => {
      expect(OwnershipPresets.SERVER_PRIVATE.write).to.equal(
        WriteAuthority.SERVER_ONLY
      );
      expect(OwnershipPresets.SERVER_PRIVATE.read).to.equal(
        ReadVisibility.SERVER_ONLY
      );
    });

    it("ADMIN_ONLY should be server write, whitelist read", () => {
      expect(OwnershipPresets.ADMIN_ONLY.write).to.equal(
        WriteAuthority.SERVER_ONLY
      );
      expect(OwnershipPresets.ADMIN_ONLY.read).to.equal(
        ReadVisibility.WHITELIST
      );
    });

    it("PUBLIC should be any write, all clients read", () => {
      expect(OwnershipPresets.PUBLIC.write).to.equal(WriteAuthority.ANY);
      expect(OwnershipPresets.PUBLIC.read).to.equal(ReadVisibility.ALL_CLIENTS);
    });
  });

  describe("Write Authority Validation", () => {
    let world: World;
    let playerEntity: Entity;
    const ownerClientId = "client-owner-123";
    const otherClientId = "client-other-456";

    beforeEach(() => {
      world = new World();
      playerEntity = new Entity("player-1");
      playerEntity.addComponent(
        ClientRefComponent.Builder.create()
          .withClientId(ownerClientId)
          .withLabel("Player 1")
          .build()
      );
      world.registerEntity(playerEntity);
    });

    describe("SERVER_ONLY write authority", () => {
      beforeEach(() => {
        playerEntity.addComponent(new ServerOwnedComponent(100));
      });

      it("should allow server to modify", async () => {
        const executor = new OperationExecutor(world, SERVER_CONTEXT);
        const operation = OperationFactory.updateComponent(
          playerEntity.id,
          ServerOwnedComponent,
          (draft) => {
            (draft as ServerOwnedComponent).value = 200;
          },
          DirtyFlag.METADATA
        );
        executor.queueOperation(operation);
        await executor.executeOperations();

        const component = playerEntity.getComponent(ServerOwnedComponent);
        expect(component?.value).to.equal(200);
      });

      it("should reject client modification in development (throws)", async () => {
        const clientContext = createClientContext(ownerClientId, "development");
        const executor = new OperationExecutor(world, clientContext);
        const operation = OperationFactory.updateComponent(
          playerEntity.id,
          ServerOwnedComponent,
          (draft) => {
            (draft as ServerOwnedComponent).value = 999;
          },
          DirtyFlag.METADATA
        );
        executor.queueOperation(operation);

        try {
          await executor.executeOperations();
          expect.fail("Should have thrown");
        } catch (error) {
          expect((error as Error).message).to.include(
            "Write authority violation"
          );
        }

        // Value should be unchanged
        const component = playerEntity.getComponent(ServerOwnedComponent);
        expect(component?.value).to.equal(100);
      });

      it("should silently reject client modification in production", async () => {
        const clientContext = createClientContext(ownerClientId, "production");
        const executor = new OperationExecutor(world, clientContext);
        const operation = OperationFactory.updateComponent(
          playerEntity.id,
          ServerOwnedComponent,
          (draft) => {
            (draft as ServerOwnedComponent).value = 999;
          },
          DirtyFlag.METADATA
        );
        executor.queueOperation(operation);
        await executor.executeOperations();

        // Should complete without throwing, but value unchanged
        const component = playerEntity.getComponent(ServerOwnedComponent);
        expect(component?.value).to.equal(100);
      });
    });

    describe("CLIENT_OWNER write authority", () => {
      beforeEach(() => {
        playerEntity.addComponent(new ClientOwnedComponent(50));
      });

      it("should allow owning client to modify", async () => {
        const clientContext = createClientContext(ownerClientId, "production");
        const executor = new OperationExecutor(world, clientContext);
        const operation = OperationFactory.updateComponent(
          playerEntity.id,
          ClientOwnedComponent,
          (draft) => {
            (draft as ClientOwnedComponent).value = 75;
          },
          DirtyFlag.POSITION
        );
        executor.queueOperation(operation);
        await executor.executeOperations();

        const component = playerEntity.getComponent(ClientOwnedComponent);
        expect(component?.value).to.equal(75);
      });

      it("should allow server to modify", async () => {
        const executor = new OperationExecutor(world, SERVER_CONTEXT);
        const operation = OperationFactory.updateComponent(
          playerEntity.id,
          ClientOwnedComponent,
          (draft) => {
            (draft as ClientOwnedComponent).value = 100;
          },
          DirtyFlag.POSITION
        );
        executor.queueOperation(operation);
        await executor.executeOperations();

        const component = playerEntity.getComponent(ClientOwnedComponent);
        expect(component?.value).to.equal(100);
      });

      it("should reject non-owner client modification", async () => {
        const otherContext = createClientContext(otherClientId, "development");
        const executor = new OperationExecutor(world, otherContext);
        const operation = OperationFactory.updateComponent(
          playerEntity.id,
          ClientOwnedComponent,
          (draft) => {
            (draft as ClientOwnedComponent).value = 999;
          },
          DirtyFlag.POSITION
        );
        executor.queueOperation(operation);

        try {
          await executor.executeOperations();
          expect.fail("Should have thrown");
        } catch (error) {
          expect((error as Error).message).to.include(
            "Write authority violation"
          );
        }

        const component = playerEntity.getComponent(ClientOwnedComponent);
        expect(component?.value).to.equal(50);
      });
    });

    describe("ANY write authority", () => {
      beforeEach(() => {
        playerEntity.addComponent(new PublicComponent("initial"));
      });

      it("should allow any client to modify", async () => {
        const clientContext = createClientContext(otherClientId, "production");
        const executor = new OperationExecutor(world, clientContext);
        const operation = OperationFactory.updateComponent(
          playerEntity.id,
          PublicComponent,
          (draft) => {
            (draft as PublicComponent).data = "modified";
          },
          DirtyFlag.METADATA
        );
        executor.queueOperation(operation);
        await executor.executeOperations();

        const component = playerEntity.getComponent(PublicComponent);
        expect(component?.data).to.equal("modified");
      });

      it("should allow server to modify", async () => {
        const executor = new OperationExecutor(world, SERVER_CONTEXT);
        const operation = OperationFactory.updateComponent(
          playerEntity.id,
          PublicComponent,
          (draft) => {
            (draft as PublicComponent).data = "server-modified";
          },
          DirtyFlag.METADATA
        );
        executor.queueOperation(operation);
        await executor.executeOperations();

        const component = playerEntity.getComponent(PublicComponent);
        expect(component?.data).to.equal("server-modified");
      });
    });
  });

  describe("Read Visibility Filtering", () => {
    let entity: Entity;
    const ownerClientId = "owner-123";
    const otherClientId = "other-456";
    const adminClientId = "admin-789";

    beforeEach(() => {
      entity = new Entity("test-entity");
      entity.addComponent(
        ClientRefComponent.Builder.create().withClientId(ownerClientId).build()
      );
    });

    describe("ALL_CLIENTS visibility", () => {
      beforeEach(() => {
        entity.addComponent(new ClientOwnedComponent(100));
      });

      it("should be visible to owner client", () => {
        const visible = isComponentVisible(
          entity,
          ClientOwnedComponent,
          ownerClientId
        );
        expect(visible).to.be.true;
      });

      it("should be visible to other clients", () => {
        const visible = isComponentVisible(
          entity,
          ClientOwnedComponent,
          otherClientId
        );
        expect(visible).to.be.true;
      });

      it("should be visible to server", () => {
        const visible = isComponentVisible(entity, ClientOwnedComponent, null);
        expect(visible).to.be.true;
      });
    });

    describe("OWNER_ONLY visibility", () => {
      beforeEach(() => {
        entity.addComponent(new ClientPrivateComponent("secret-data"));
      });

      it("should be visible to owner client", () => {
        const visible = isComponentVisible(
          entity,
          ClientPrivateComponent,
          ownerClientId
        );
        expect(visible).to.be.true;
      });

      it("should NOT be visible to other clients", () => {
        const visible = isComponentVisible(
          entity,
          ClientPrivateComponent,
          otherClientId
        );
        expect(visible).to.be.false;
      });

      it("should be visible to server", () => {
        const visible = isComponentVisible(
          entity,
          ClientPrivateComponent,
          null
        );
        expect(visible).to.be.true;
      });
    });

    describe("SERVER_ONLY visibility", () => {
      beforeEach(() => {
        entity.addComponent(new ServerPrivateComponent("ai-state"));
      });

      it("should NOT be visible to owner client", () => {
        const visible = isComponentVisible(
          entity,
          ServerPrivateComponent,
          ownerClientId
        );
        expect(visible).to.be.false;
      });

      it("should NOT be visible to other clients", () => {
        const visible = isComponentVisible(
          entity,
          ServerPrivateComponent,
          otherClientId
        );
        expect(visible).to.be.false;
      });

      it("should be visible to server", () => {
        const visible = isComponentVisible(
          entity,
          ServerPrivateComponent,
          null
        );
        expect(visible).to.be.true;
      });
    });

    describe("WHITELIST visibility", () => {
      const whitelistChecker: WhitelistChecker = (
        clientId,
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        _componentType,
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        _entity
      ) => {
        return clientId === adminClientId;
      };

      beforeEach(() => {
        entity.addComponent(new AdminOnlyComponent("debug-info"));
      });

      it("should be visible to whitelisted client", () => {
        const visible = isComponentVisible(
          entity,
          AdminOnlyComponent,
          adminClientId,
          whitelistChecker
        );
        expect(visible).to.be.true;
      });

      it("should NOT be visible to non-whitelisted client", () => {
        const visible = isComponentVisible(
          entity,
          AdminOnlyComponent,
          otherClientId,
          whitelistChecker
        );
        expect(visible).to.be.false;
      });

      it("should NOT be visible without whitelist checker", () => {
        const visible = isComponentVisible(
          entity,
          AdminOnlyComponent,
          adminClientId
        );
        expect(visible).to.be.false;
      });

      it("should be visible to server", () => {
        const visible = isComponentVisible(entity, AdminOnlyComponent, null);
        expect(visible).to.be.true;
      });
    });
  });

  describe("getVisibleComponents", () => {
    let entity: Entity;
    const ownerClientId = "owner-123";
    const otherClientId = "other-456";

    beforeEach(() => {
      entity = new Entity("test-entity");
      entity.addComponent(
        ClientRefComponent.Builder.create().withClientId(ownerClientId).build()
      );
      entity.addComponent(new ClientOwnedComponent(100));
      entity.addComponent(new ClientPrivateComponent("secret"));
      entity.addComponent(new ServerPrivateComponent("ai-state"));
    });

    it("should return all components for server", () => {
      const components = getVisibleComponents(entity, null);
      // ClientOwned + ClientPrivate + ServerPrivate = 3 (ClientRef is not networked)
      expect(components.length).to.equal(3);
    });

    it("should return owner-visible components for owner", () => {
      const components = getVisibleComponents(entity, ownerClientId);
      // ClientOwned + ClientPrivate = 2
      expect(components.length).to.equal(2);
    });

    it("should return only public components for other clients", () => {
      const components = getVisibleComponents(entity, otherClientId);
      // ClientOwned only
      expect(components.length).to.equal(1);
    });
  });

  describe("Instance-level ownership override", () => {
    let world: World;
    let entity: Entity;
    const ownerClientId = "owner-123";

    beforeEach(() => {
      world = new World();
      entity = new Entity("test-entity");
      entity.addComponent(
        ClientRefComponent.Builder.create().withClientId(ownerClientId).build()
      );
      // Add a component with CLIENT_AUTHORITATIVE ownership
      entity.addComponent(new ClientOwnedComponent(100));
      world.registerEntity(entity);
    });

    it("should use class default when no override", () => {
      const ownership = getComponentOwnership(entity, ClientOwnedComponent);
      expect(ownership.write).to.equal(WriteAuthority.CLIENT_OWNER);
      expect(ownership.read).to.equal(ReadVisibility.ALL_CLIENTS);
    });

    it("should use instance override when set", () => {
      entity.setComponentOwnership(
        ClientOwnedComponent,
        OwnershipPresets.SERVER_AUTHORITATIVE
      );

      const ownership = getComponentOwnership(entity, ClientOwnedComponent);
      expect(ownership.write).to.equal(WriteAuthority.SERVER_ONLY);
      expect(ownership.read).to.equal(ReadVisibility.ALL_CLIENTS);
    });

    it("should revert to class default when override cleared", () => {
      entity.setComponentOwnership(
        ClientOwnedComponent,
        OwnershipPresets.SERVER_AUTHORITATIVE
      );
      entity.clearComponentOwnership(ClientOwnedComponent);

      const ownership = getComponentOwnership(entity, ClientOwnedComponent);
      expect(ownership.write).to.equal(WriteAuthority.CLIENT_OWNER);
    });

    it("should affect write validation with override", async () => {
      // Override to SERVER_ONLY - client should not be able to modify
      entity.setComponentOwnership(
        ClientOwnedComponent,
        OwnershipPresets.SERVER_AUTHORITATIVE
      );

      const clientContext = createClientContext(ownerClientId, "development");
      const executor = new OperationExecutor(world, clientContext);
      const operation = OperationFactory.updateComponent(
        entity.id,
        ClientOwnedComponent,
        (draft) => {
          (draft as ClientOwnedComponent).value = 999;
        },
        DirtyFlag.POSITION
      );
      executor.queueOperation(operation);

      try {
        await executor.executeOperations();
        expect.fail("Should have thrown");
      } catch (error) {
        expect((error as Error).message).to.include(
          "Write authority violation"
        );
      }
    });
  });

  describe("filterEntitiesForRecipient", () => {
    let entities: Map<string, Entity>;
    const client1 = "client-1";
    const client2 = "client-2";

    beforeEach(() => {
      entities = new Map();

      // Entity owned by client1
      const entity1 = new Entity("entity-1");
      entity1.addComponent(
        ClientRefComponent.Builder.create().withClientId(client1).build()
      );
      entity1.addComponent(new ClientOwnedComponent(100));
      entity1.addComponent(new ClientPrivateComponent("private-1"));
      entities.set(entity1.id, entity1);

      // Entity owned by client2
      const entity2 = new Entity("entity-2");
      entity2.addComponent(
        ClientRefComponent.Builder.create().withClientId(client2).build()
      );
      entity2.addComponent(new ClientOwnedComponent(200));
      entity2.addComponent(new ClientPrivateComponent("private-2"));
      entities.set(entity2.id, entity2);

      // Server-only entity (no client ref, but has server private component)
      const entity3 = new Entity("entity-3");
      entity3.addComponent(new ServerPrivateComponent("server-secret"));
      entities.set(entity3.id, entity3);
    });

    it("should return all entities with all components for server", () => {
      const filtered = filterEntitiesForRecipient(entities, null);
      expect(filtered.size).to.equal(3);
    });

    it("should filter private components for client1", () => {
      const filtered = filterEntitiesForRecipient(entities, client1);

      // entity-1: ClientOwned + ClientPrivate = 2
      // entity-2: ClientOwned = 1
      // entity-3: excluded (ServerPrivate is server-only)
      expect(filtered.size).to.equal(2);
      expect(filtered.get("entity-1")?.length).to.equal(2);
      expect(filtered.get("entity-2")?.length).to.equal(1);
    });

    it("should filter private components for client2", () => {
      const filtered = filterEntitiesForRecipient(entities, client2);

      // entity-1: ClientOwned = 1
      // entity-2: ClientOwned + ClientPrivate = 2
      expect(filtered.size).to.equal(2);
      expect(filtered.get("entity-1")?.length).to.equal(1);
      expect(filtered.get("entity-2")?.length).to.equal(2);
    });
  });

  describe("ClientRefComponent", () => {
    it("should create via builder", () => {
      const clientRef = ClientRefComponent.Builder.create()
        .withClientId("test-123")
        .withLabel("Test Player")
        .build();

      expect(clientRef.clientId).to.equal("test-123");
      expect(clientRef.label).to.equal("Test Player");
      expect(clientRef.type).to.equal("ClientRefComponent");
    });

    it("should require clientId", () => {
      expect(() => {
        ClientRefComponent.Builder.create().build();
      }).to.throw("ClientRefComponent requires a clientId");
    });

    it("should allow optional label", () => {
      const clientRef = ClientRefComponent.Builder.create()
        .withClientId("test-123")
        .build();

      expect(clientRef.clientId).to.equal("test-123");
      expect(clientRef.label).to.be.undefined;
    });
  });
});
