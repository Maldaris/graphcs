import 'reflect-metadata';
import { expect } from 'chai';
import {
  Entity,
  World,
  BaseComponent,
  Networked,
  NetworkField,
  AutoserdesBuilder,
  DeserializedData,
  DirtyFlag,
  ReadVisibility,
  WriteAuthority,
} from '../../../src';
import { StateChannel } from '../../../src/network/channels/StateChannel';
import { MessageFactory } from '../../../src/network/messages/factory';
import { NetworkOperation } from '../../../src/network/messages/operations';

@Networked()
class PublicTag extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.METADATA;

  @NetworkField()
  public name: string;

  constructor(name = '') {
    super();
    this.name = name;
  }

  static Builder = class implements AutoserdesBuilder<PublicTag> {
    _name = '';
    static create() { return new this(); }
    static fromData(data: DeserializedData) { return this.create().withName((data.name as string) ?? ''); }
    withName(v: string) { this._name = v; return this; }
    build() { return new PublicTag(this._name); }
  };
}

@Networked({ ownership: { write: WriteAuthority.SERVER_ONLY, read: ReadVisibility.WHITELIST } })
class RangeGauge extends BaseComponent {
  static readonly dirtyFlag = DirtyFlag.INTERACTION;

  @NetworkField()
  public percent: number;

  constructor(percent = 100) {
    super();
    this.percent = percent;
  }

  static Builder = class implements AutoserdesBuilder<RangeGauge> {
    _percent = 100;
    static create() { return new this(); }
    static fromData(data: DeserializedData) { return this.create().withPercent((data.percent as number) ?? 100); }
    withPercent(v: number) { this._percent = v; return this; }
    build() { return new RangeGauge(this._percent); }
  };
}

const percentOf = (op: NetworkOperation | undefined) => (op?.op === 'set_component' ? op.component.percent : undefined);

const gaugeOps = (ops: NetworkOperation[]) =>
  ops.filter(op => (op.op === 'set_component' && op.component.type === 'RangeGauge')
    || (op.op === 'remove_component' && op.componentType === 'RangeGauge'));

describe('StateChannel whitelist', () => {
  let world: World;
  let channel: StateChannel;
  let inRange: Set<string>;
  let mob: Entity;

  /** One sync for `clientId`, then the dirty flags cleared as `sendUpdates` does. */
  const sync = (clientId: string) => {
    const ops = channel.buildOperationsForClient(clientId, channel.getDirtyEntities(), new Map(), new Set());
    channel.clearDirtyFlags();
    return ops;
  };

  const setPercent = (percent: number) => {
    mob.getComponent(RangeGauge)!.percent = percent;
    mob.markDirty(RangeGauge.dirtyFlag);
  };

  beforeEach(() => {
    world = new World();
    inRange = new Set();
    channel = StateChannel.Builder.create()
      .withWorld(world)
      .withMessageFactory(new MessageFactory())
      .withWhitelistChecker(clientId => inRange.has(clientId))
      .build();
    mob = new Entity('mob-1');
    mob.addComponent(new PublicTag('goblin'));
    mob.addComponent(new RangeGauge(100));
    world.createEntity(mob);
    channel.clearDirtyFlags();
  });

  it('denies every client without a checker', () => {
    channel.setWhitelistChecker(null);
    inRange.add('c1');
    setPercent(50);
    expect(gaugeOps(sync('c1'))).to.deep.equal([]);
  });

  it('sends the whole component when a client comes into range, even when it is not dirty', () => {
    expect(gaugeOps(sync('c1'))).to.deep.equal([]);
    inRange.add('c1');
    const ops = gaugeOps(sync('c1'));
    expect(ops).to.have.length(1);
    expect(ops[0]).to.include({ op: 'set_component', entityId: 'mob-1' });
    expect(gaugeOps(sync('c1'))).to.deep.equal([]);
  });

  it('sends one update for a dirty change in range', () => {
    inRange.add('c1');
    sync('c1');
    setPercent(40);
    const ops = gaugeOps(sync('c1'));
    expect(ops).to.have.length(1);
    expect(ops[0]).to.deep.include({ op: 'set_component' });
    expect(percentOf(ops[0])).to.equal(40);
  });

  it('removes the component when the client leaves range and sends nothing while it is away', () => {
    inRange.add('c1');
    sync('c1');
    inRange.delete('c1');
    expect(gaugeOps(sync('c1'))).to.deep.equal([{ op: 'remove_component', entityId: 'mob-1', componentType: 'RangeGauge', serverTick: 0 }]);
    setPercent(10);
    expect(gaugeOps(sync('c1'))).to.deep.equal([]);
    inRange.add('c1');
    const back = gaugeOps(sync('c1'));
    expect(back).to.have.length(1);
    expect(percentOf(back[0])).to.equal(10);
  });

  it('tracks each client on its own', () => {
    inRange.add('c1');
    expect(gaugeOps(sync('c1'))).to.have.length(1);
    expect(gaugeOps(sync('c2'))).to.deep.equal([]);
  });

  it('counts a full world state as sent', () => {
    const sent: string[] = [];
    channel.setSendCallback((_clientId, data) => sent.push(data));
    inRange.add('c1');
    channel.sendWorldState('c1');
    expect(sent[0]).to.contain('RangeGauge');
    expect(gaugeOps(sync('c1'))).to.deep.equal([]);
  });

  it('sends nothing for a removed entity beyond its delete', () => {
    inRange.add('c1');
    sync('c1');
    world.removeEntity(mob.id);
    expect(gaugeOps(channel.buildOperationsForClient('c1', [], new Map(), new Set([mob.id])))).to.deep.equal([]);
  });
});
