/**
 * OperatorDirectory Feature Component
 *
 * Every operator in the Harbormaster registry with its fleet: each vessel's
 * capacity and latest docking, filterable by operator. A vessel with no
 * docking on record says so rather than dropping out of its operator's fleet.
 */
import { $, component$, Resource, useComputed$, useResource$, useSignal, useStore } from '@builder.io/qwik';
import { query } from '../../platform/bff/bff';
import { formatMass, operators, REGISTRY_QUERY, registryRows, STATUS_COLOR, type RegistryData, type RegistryRow } from '../shared/registry';

const wrap = { background: '#0e1226', color: '#dfe4ff', 'border-radius': '12px', padding: '20px', 'font-family': 'system-ui, sans-serif' };
const group = { border: '1px solid #1c2340', 'border-radius': '10px', padding: '12px', 'margin-bottom': '12px' };
const control = { background: '#141a33', color: '#dfe4ff', border: '1px solid #1c2340', 'border-radius': '6px', padding: '5px 6px', 'font-size': '12px' };

export type OperatorDirectoryProps = Record<string, never>;

/** Rows by operator, in registry order. */
function byOperator(rows: RegistryRow[]): Array<[string, RegistryRow[]]> {
  const groups = new Map<string, RegistryRow[]>();
  for (const row of rows) groups.set(row.vessel.operatorName, [...(groups.get(row.vessel.operatorName) ?? []), row]);
  return [...groups.entries()];
}

export const OperatorDirectory = component$<OperatorDirectoryProps>(() => {
  const operator = useSignal('ALL');
  // The query result lives in a store, so the operator filter re-derives
  // rows without asking the BFF again.
  const state = useStore<{ data?: RegistryData }>({});
  const registry = useResource$<RegistryData>(async () => {
    const data = await query<RegistryData>(REGISTRY_QUERY);
    state.data = data;
    return data;
  });
  const groups = useComputed$(() =>
    state.data ? byOperator(registryRows(state.data, operator.value === 'ALL' ? undefined : operator.value)) : [],
  );
  const onOperator = $((_: Event, el: HTMLSelectElement) => {
    operator.value = el.value;
  });

  return (
    <div style={wrap}>
      <Resource
        value={registry}
        onPending={() => <p style={{ color: '#5d6690' }}>Reading the directory…</p>}
        onRejected={(err) => <p style={{ color: '#c33b4e' }}>Directory unavailable: {err.message}</p>}
        onResolved={(data) => (
          <>
            <div style={{ display: 'flex', 'justify-content': 'space-between', 'align-items': 'baseline', 'margin-bottom': '12px' }}>
              <div>
                <h2 style={{ margin: '0 0 4px', 'font-size': '18px' }}>🛰️ Operator Directory</h2>
                <p style={{ margin: '0', color: '#5d6690', 'font-size': '12px' }}>Harbormaster registry · each operator’s fleet · latest docking</p>
              </div>
              <label style={{ display: 'flex', 'align-items': 'center', gap: '6px', 'font-size': '12px', color: '#8b93b5' }}>
                Operator
                <select value={operator.value} onChange$={onOperator} style={control}>
                  <option value="ALL">All</option>
                  {operators(data.listVessels).map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </label>
            </div>
            {groups.value.map(([name, rows]) => (
              <section key={name} style={group} data-operator={name}>
                <div style={{ display: 'flex', 'justify-content': 'space-between', 'align-items': 'baseline', 'margin-bottom': '6px' }}>
                  <strong style={{ 'font-size': '13px' }}>{name}</strong>
                  <span style={{ 'font-size': '12px', color: '#8b93b5' }}>
                    {`${formatMass(rows.reduce((kg, r) => kg + r.vessel.maxCapacityKg, 0))} registered`}
                  </span>
                </div>
                <ul style={{ margin: '0', padding: '0', 'list-style': 'none' }}>
                  {rows.map(({ vessel, docking }) => (
                    <li
                      key={vessel.vesselRegistryNo}
                      data-vessel={vessel.vesselRegistryNo}
                      style={{ display: 'grid', 'grid-template-columns': '80px 1fr 70px 110px', gap: '8px', 'font-size': '12px', padding: '3px 0' }}
                    >
                      <span style={{ color: '#8b93b5' }}>{vessel.vesselRegistryNo}</span>
                      <span>{vessel.vesselName}</span>
                      <span style={{ 'font-variant-numeric': 'tabular-nums' }}>{formatMass(vessel.maxCapacityKg)}</span>
                      <span style={{ color: docking ? (STATUS_COLOR[docking.statusCode] ?? '#8b93b5') : '#5d6690', 'font-weight': 700, 'font-size': '10px', 'text-align': 'right' }}>
                        {docking ? `${docking.statusCode} · ${docking.berthId}` : 'never docked'}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      />
    </div>
  );
});

export default OperatorDirectory;
