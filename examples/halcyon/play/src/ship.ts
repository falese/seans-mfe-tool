/**
 * The serverless stand-in for everything between the stations and the
 * simulation: the BFF, the daemon and the shell's routing.
 *
 * The simulation is the real one, compiled to WebAssembly. Each station keeps
 * its own query declarations from its manifest (queries.json, generated at
 * build time), and after every tick each `halcyon.dirty.<domain>` key re-runs
 * the queries whose `refetchOn` names it, as ADR-132's runtime does. Station
 * code is unchanged: only its two platform modules are swapped (stubs/).
 */
import init, { Ship } from './pkg/halcyon_sim.js';
import QUERIES from './queries.json';

type Result = { data: unknown; errors?: unknown[] };
type Listener = (result: Result) => void;
type Context = { inputs?: Record<string, unknown> };

const VIEWS: Record<string, string> = {
  getStatus: 'status', getPower: 'power', getHelm: 'helm', getShields: 'shields',
  getWeapons: 'weapons', getHull: 'hull', getContacts: 'contacts', getLog: 'log',
};
const ORDERS: Record<string, string> = {
  setAllocation: 'allocation', setCourse: 'course', setTarget: 'target', fireBeams: 'fire-beams',
  fireTorpedo: 'fire-torpedo', reinforceShield: 'shield-reinforce', setOverload: 'overload',
  setClock: 'clock', resetScenario: 'reset',
};

let ship: Ship | undefined;
const stations: OfflineMfe[] = [];

/** A state key against a `refetchOn` pattern: exact, or one trailing `.*`. */
function matches(pattern: string, key: string): boolean {
  return pattern.endsWith('.*') ? key.startsWith(pattern.slice(0, -1)) && key.length > pattern.length - 1 : pattern === key;
}

/** Answer a read the way the station's BFF would: one view per field asked for. */
function read(document: string): Result {
  const data: Record<string, unknown> = {};
  for (const [field, domain] of Object.entries(VIEWS)) {
    if (new RegExp(`\\b${field}\\b`).test(document) && ship) data[field] = JSON.parse(ship.view(domain));
  }
  return { data };
}

/** The order's body from the mutation's `input:` argument and its variables. */
function orderBody(document: string, variables: Record<string, unknown>): Record<string, unknown> {
  const whole = /input:\s*\$(\w+)/.exec(document);
  if (whole) return (variables[whole[1]] as Record<string, unknown>) ?? {};
  const literal = /input:\s*\{([^}]*)\}/.exec(document);
  const body: Record<string, unknown> = {};
  for (const pair of (literal?.[1] ?? '').split(',')) {
    const m = /(\w+)\s*:\s*\$(\w+)/.exec(pair);
    if (m) body[m[1]] = variables[m[2]];
  }
  return body;
}

export async function mutate<T>(document: string, variables: Record<string, unknown> = {}): Promise<T> {
  const field = Object.keys(ORDERS).find((f) => new RegExp(`\\b${f}\\b`).test(document));
  if (!field || !ship) throw new Error('Unknown order');
  const answer = JSON.parse(ship.order(ORDERS[field], JSON.stringify(orderBody(document, variables))));
  return { [field]: answer } as T;
}

export async function query<T>(document: string): Promise<T> {
  return read(document).data as T;
}

/** One station's `mfe`: query(), onQueryResult(), and ADR-132's refetch. */
export class OfflineMfe {
  private readonly remembered = new Map<string, string>();
  private readonly listeners = new Map<string, Set<Listener>>();
  constructor(private readonly queries: Array<{ name: string; refetchOn: string[] }>) {
    stations.push(this);
  }

  async query(context: Context): Promise<Result> {
    await ready;
    const name = context.inputs?.name as string | undefined;
    const document = String(context.inputs?.document ?? '');
    if (name) this.remembered.set(name, document);
    const result = read(document);
    if (name) this.notify(name, result);
    return result;
  }

  onQueryResult(name: string, listener: Listener): () => void {
    const set = this.listeners.get(name) ?? new Set<Listener>();
    this.listeners.set(name, set);
    set.add(listener);
    return () => set.delete(listener);
  }

  /** The keys one tick produced: each matching declared query runs once. */
  deliver(keys: string[]): void {
    for (const q of this.queries) {
      const document = this.remembered.get(q.name);
      if (document && keys.some((k) => q.refetchOn.some((p) => matches(p, k)))) this.notify(q.name, read(document));
    }
  }

  private notify(name: string, result: Result): void {
    for (const l of Array.from(this.listeners.get(name) ?? [])) l(result);
  }
}

export function station(name: keyof typeof QUERIES): OfflineMfe {
  return new OfflineMfe(QUERIES[name]);
}

/** The clock: one tick per second per speed step; a paused ship still applies orders. */
function run(): void {
  if (!ship) return;
  const keys = (JSON.parse(ship.step()) as string[]).map((d) => `halcyon.dirty.${d}`);
  if (keys.length) for (const s of stations) s.deliver(keys);
  setTimeout(run, ship.paused() ? 200 : 1000 / ship.speed());
}

export const ready: Promise<void> = init().then(() => {
  ship = new Ship(42);
  run();
});
