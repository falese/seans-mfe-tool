/**
 * ADR-132 §4: the LayoutManager routes the daemon's ACTION_ECHO of a
 * STATE_UPDATE down the channel of every mounted slot. It does no matching —
 * each MFE decides whether the key concerns it. Refs #484.
 */
import {
  LayoutManager,
  type AdaptorHelpers,
  type DaemonEnvelope,
  type ExperienceAdaptor,
  type SlotElementLike,
} from '../layout-manager';

class FakeSlotElement implements SlotElementLike {
  innerHTML = '';
  attributes: Record<string, string> = {};
  children: unknown[] = [];
  appendChild(child: unknown): unknown {
    this.children.push(child);
    return child;
  }
  remove(): void {}
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  addEventListener(): void {}
}

class FakeTransport {
  onMessage: ((envelope: DaemonEnvelope) => void) | null = null;
  start(onMessage: (envelope: DaemonEnvelope) => void): void {
    this.onMessage = onMessage;
  }
  stop(): void {}
  async send(): Promise<void> {}
  emitExperience(id: string, slot: string): void {
    this.onMessage?.({
      direction: 'COMPONENT',
      kind: 'COMPONENT_UPDATE',
      payload: {
        id,
        type: 'EXPERIENCE',
        data: {
          id,
          mfe: `mfe-${id}`,
          capability: 'Cap',
          output: {},
          contentType: 'test/adaptor',
          props: { slot },
          createdAt: new Date().toISOString(),
        },
      },
    });
  }
  emitEcho(payload: Record<string, unknown>): void {
    this.onMessage?.({ direction: 'ACTION', kind: 'ACTION_ECHO', payload, metadata: { acknowledged: true } });
  }
}

const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

/** An adaptor that records what each mounted slot's channel hears. */
function listeningAdaptor() {
  const heard: Record<string, Array<[string, Record<string, unknown>]>> = {};
  const adaptor: ExperienceAdaptor = {
    async mount(experience, _slot, helpers?: AdaptorHelpers) {
      const id = (experience as { id: string }).id;
      heard[id] = [];
      helpers?.channel?.onStateKey?.((key, data) => heard[id].push([key, data]));
      return () => undefined;
    },
  };
  return { adaptor, heard };
}

function setup() {
  const { adaptor, heard } = listeningAdaptor();
  const transport = new FakeTransport();
  const manager = new LayoutManager({
    container: { appendChild: (c: unknown) => c },
    transport,
    adaptors: { 'test/adaptor': adaptor },
    createSlotElement: () => new FakeSlotElement(),
  });
  manager.start();
  return { manager, transport, heard };
}

const STATE_UPDATE = {
  id: 'a1',
  componentId: 'halcyon-sim',
  actionType: 'STATE_UPDATE',
  stateKey: 'halcyon.dirty.shields',
  data: { tick: 42 },
  timestamp: 't',
};

describe('LayoutManager routes state keys to mounted MFEs (ADR-132 §4)', () => {
  it('delivers an echoed STATE_UPDATE key and data to every mounted slot', async () => {
    const { transport, heard } = setup();
    transport.emitExperience('e-1', 'main');
    transport.emitExperience('e-2', 'plot');
    await flush();

    transport.emitEcho(STATE_UPDATE);
    await flush();

    expect(heard['e-1']).toEqual([['halcyon.dirty.shields', { tick: 42 }]]);
    expect(heard['e-2']).toEqual([['halcyon.dirty.shields', { tick: 42 }]]);
  });

  it('ignores echoes of other actions and echoes with no state key', async () => {
    const { transport, heard } = setup();
    transport.emitExperience('e-1', 'main');
    await flush();

    transport.emitEcho({ ...STATE_UPDATE, actionType: 'CLICK' });
    transport.emitEcho({ ...STATE_UPDATE, stateKey: undefined });
    transport.emitEcho({ ...STATE_UPDATE, stateKey: 42 });
    await flush();

    expect(heard['e-1']).toEqual([]);
  });

  it('delivers an empty object when the update carried no data', async () => {
    const { transport, heard } = setup();
    transport.emitExperience('e-1', 'main');
    await flush();

    transport.emitEcho({ ...STATE_UPDATE, data: undefined });
    await flush();

    expect(heard['e-1']).toEqual([['halcyon.dirty.shields', {}]]);
  });

  it('stops delivering to a replaced experience — only the current occupant hears keys', async () => {
    const { transport, heard } = setup();
    transport.emitExperience('e-1', 'main');
    await flush();
    transport.emitExperience('e-2', 'main');
    await flush();

    transport.emitEcho(STATE_UPDATE);
    await flush();

    expect(heard['e-1']).toEqual([]);
    expect(heard['e-2']).toEqual([['halcyon.dirty.shields', { tick: 42 }]]);
  });
});
