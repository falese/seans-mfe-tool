/**
 * ADR-132 §2 and §5: named queries are remembered, and a control-plane state
 * key matching a query's `refetchOn` re-runs it through the unchanged
 * `doQuery` and notifies its listeners. Refs #484.
 */
import { BaseMFE } from '../base-mfe';
import type { Context, QueryInput, TelemetryEvent } from '../context';
import type {
  LoadResult,
  RenderResult,
  HealthResult,
  DescribeResult,
  SchemaResult,
  EmitResult,
  ControlPlaneStateResult,
  QueryResult,
} from '../base-mfe';
import { DaemonChannel } from '../daemon-channel';
import type { DSLManifest } from '@seans-mfe/dsl';

class TestMFE extends BaseMFE {
  public readonly calls: QueryInput[] = [];
  public respond: (input: QueryInput) => Promise<QueryResult> = async (input) => ({
    data: { n: this.calls.length, doc: input.document },
  });

  protected async doQuery(ctx: Context): Promise<QueryResult> {
    const input = ctx.inputs as unknown as QueryInput;
    this.calls.push(input);
    return this.respond(input);
  }
  protected async doLoad(_ctx: Context): Promise<LoadResult> {
    return { status: 'loaded', timestamp: new Date() };
  }
  protected async doRender(_ctx: Context): Promise<RenderResult> {
    return { status: 'rendered', timestamp: new Date() };
  }
  protected async doRefresh(_ctx: Context): Promise<void> {}
  protected async doAuthorizeAccess(_ctx: Context): Promise<boolean> {
    return true;
  }
  protected async doHealth(_ctx: Context): Promise<HealthResult> {
    return { status: 'healthy', checks: [], timestamp: new Date() };
  }
  protected async doDescribe(_ctx: Context): Promise<DescribeResult> {
    return { name: 'test', version: '1.0.0', type: 'remote', capabilities: [], manifest: this.manifest };
  }
  protected async doSchema(_ctx: Context): Promise<SchemaResult> {
    return { schema: '{}', format: 'json' };
  }
  protected async doEmit(_ctx: Context): Promise<EmitResult> {
    return { emitted: true };
  }
  protected async doUpdateControlPlaneState(_ctx: Context): Promise<ControlPlaneStateResult> {
    return { acknowledged: true, correlationId: 'test' };
  }
}

const MANIFEST = {
  name: 'halcyon-tactical',
  version: '0.1.0',
  type: 'remote',
  language: 'typescript',
  capabilities: [],
  data: {
    sources: [],
    queries: [
      { name: 'shieldStatus', refetchOn: ['halcyon.dirty.shields', 'halcyon.alert.*'] },
      { name: 'contacts', refetchOn: ['halcyon.dirty.contacts'] },
    ],
  },
} as unknown as DSLManifest;

const SHIELDS = '{ shields { fore aft } }';
const CONTACTS = '{ contacts { id } }';

function ctx(inputs: Record<string, unknown>, jwt?: string): Context {
  return { requestId: 'r', timestamp: new Date(), inputs, jwt };
}

/**
 * Let queued promise chains settle. Timers are faked globally (jest.config.js),
 * so drain microtasks rather than waiting on a timer.
 */
async function settle(): Promise<void> {
  for (let i = 0; i < 50; i++) await Promise.resolve();
}

async function setup(deps: ConstructorParameters<typeof TestMFE>[1] = {}) {
  const mfe = new TestMFE(MANIFEST, deps);
  const channel = new DaemonChannel({ send: async () => undefined }, 'main', () => true);
  mfe.attachControlPlane(channel);
  await mfe.load(ctx({})); // query is available from 'ready'
  return { mfe, channel };
}

describe('named queries (ADR-132 §2)', () => {
  it('notifies onQueryResult listeners with each result of that name', async () => {
    const { mfe } = await setup();
    const heard = jest.fn();
    mfe.onQueryResult('shieldStatus', heard);

    const result = await mfe.query(ctx({ name: 'shieldStatus', document: SHIELDS }));

    expect(heard).toHaveBeenCalledWith(result);
  });

  it('rejects a name the manifest does not declare', async () => {
    const { mfe } = await setup();
    await expect(mfe.query(ctx({ name: 'nope', document: SHIELDS }))).rejects.toThrow(
      /query "nope" is not declared in data\.queries/
    );
  });

  it('leaves unnamed queries exactly as before — not remembered, not refetched', async () => {
    const { mfe, channel } = await setup();
    await mfe.query(ctx({ document: SHIELDS }));
    channel.deliver('halcyon.dirty.shields', {});
    await settle();
    expect(mfe.calls).toHaveLength(1);
  });

  it('stops notifying a listener after it unsubscribes', async () => {
    const { mfe } = await setup();
    const heard = jest.fn();
    const off = mfe.onQueryResult('shieldStatus', heard);
    off();
    await mfe.query(ctx({ name: 'shieldStatus', document: SHIELDS }));
    expect(heard).not.toHaveBeenCalled();
  });
});

describe('refetch on a delivered state key (ADR-132 §5)', () => {
  it('re-runs the matching query with its last document, variables and jwt', async () => {
    const { mfe, channel } = await setup();
    const heard = jest.fn();
    mfe.onQueryResult('shieldStatus', heard);
    await mfe.query(ctx({ name: 'shieldStatus', document: SHIELDS, variables: { ship: 'h1' } }, 'tok'));

    channel.deliver('halcyon.dirty.shields', { tick: 7 });
    await settle();

    expect(mfe.calls).toHaveLength(2);
    expect(mfe.calls[1]).toEqual({ name: 'shieldStatus', document: SHIELDS, variables: { ship: 'h1' } });
    expect(heard).toHaveBeenCalledTimes(2);
    expect(heard.mock.calls[1][0]).toEqual({ data: { n: 2, doc: SHIELDS } });
  });

  it('matches trailing-* patterns and only the queries that list the key', async () => {
    const { mfe, channel } = await setup();
    await mfe.query(ctx({ name: 'shieldStatus', document: SHIELDS }));
    await mfe.query(ctx({ name: 'contacts', document: CONTACTS }));

    channel.deliver('halcyon.alert.battle', {});
    await settle();

    expect(mfe.calls.map((c) => c.document)).toEqual([SHIELDS, CONTACTS, SHIELDS]);
  });

  it('ignores a key that matches nothing', async () => {
    const { mfe, channel } = await setup();
    await mfe.query(ctx({ name: 'shieldStatus', document: SHIELDS }));
    channel.deliver('halcyon.dirty.engines', {});
    await settle();
    expect(mfe.calls).toHaveLength(1);
  });

  it('does nothing for a declared query that has never run — there is nothing to re-run', async () => {
    const { mfe, channel } = await setup();
    channel.deliver('halcyon.dirty.contacts', {});
    await settle();
    expect(mfe.calls).toHaveLength(0);
  });

  it('coalesces a burst: one fetch in flight plus exactly one more', async () => {
    const { mfe, channel } = await setup();
    await mfe.query(ctx({ name: 'shieldStatus', document: SHIELDS }));

    let release: () => void = () => undefined;
    mfe.respond = () =>
      new Promise<QueryResult>((resolve) => {
        release = () => resolve({ data: {} });
      });

    channel.deliver('halcyon.dirty.shields', {}); // starts refetch #1
    await settle();
    channel.deliver('halcyon.dirty.shields', {}); // pending
    channel.deliver('halcyon.dirty.shields', {}); // folds into pending
    channel.deliver('halcyon.dirty.shields', {}); // folds into pending
    expect(mfe.calls).toHaveLength(2);

    release(); // finish #1 → pending runs as #2
    await settle();
    expect(mfe.calls).toHaveLength(3);

    release(); // finish #2 → nothing pending
    await settle();
    expect(mfe.calls).toHaveLength(3);
  });

  it('keeps refetching after a failed refetch', async () => {
    const { mfe, channel } = await setup();
    await mfe.query(ctx({ name: 'shieldStatus', document: SHIELDS }));

    mfe.respond = async () => {
      throw new Error('bff down');
    };
    channel.deliver('halcyon.dirty.shields', {});
    await settle();

    mfe.respond = async () => ({ data: { ok: true } });
    const heard = jest.fn();
    mfe.onQueryResult('shieldStatus', heard);
    channel.deliver('halcyon.dirty.shields', {});
    await settle();

    expect(heard).toHaveBeenCalledWith({ data: { ok: true } });
  });

  it('emits query-refetch telemetry with the key and the query name', async () => {
    const events: TelemetryEvent[] = [];
    const { mfe, channel } = await setup({ telemetry: { emit: (e: TelemetryEvent) => events.push(e) } });
    await mfe.query(ctx({ name: 'shieldStatus', document: SHIELDS }));

    channel.deliver('halcyon.dirty.shields', {});
    await settle();

    const refetch = events.find((e) => e.name === 'query-refetch');
    expect(refetch?.metadata).toEqual(
      expect.objectContaining({ stateKey: 'halcyon.dirty.shields', query: 'shieldStatus', mfe: 'halcyon-tactical' })
    );
  });

  it('listens on the newest channel only, after a re-attach', async () => {
    const { mfe, channel: first } = await setup();
    const second = new DaemonChannel({ send: async () => undefined }, 'main', () => true);
    mfe.attachControlPlane(second);
    await mfe.query(ctx({ name: 'shieldStatus', document: SHIELDS }));

    first.deliver('halcyon.dirty.shields', {});
    await settle();
    expect(mfe.calls).toHaveLength(1);

    second.deliver('halcyon.dirty.shields', {});
    await settle();
    expect(mfe.calls).toHaveLength(2);
  });
});
