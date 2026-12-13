/**
 * OperatorFleet Feature Component
 *
 * Compact fleet card for the console status rail: vessels and registered
 * capacity per operator, and how many of each are alongside right now.
 */
import { component$, Resource, useResource$ } from '@builder.io/qwik';
import { query } from '../../platform/bff/bff';
import { formatMass, operatorFleets, REGISTRY_QUERY, type RegistryData } from '../shared/registry';

const card = { background: '#0e1226', color: '#dfe4ff', 'border-radius': '12px', padding: '14px', 'font-family': 'system-ui, sans-serif', 'font-size': '12px' };

export type OperatorFleetProps = Record<string, never>;

export const OperatorFleet = component$<OperatorFleetProps>(() => {
  const registry = useResource$<RegistryData>(() => query<RegistryData>(REGISTRY_QUERY));

  return (
    <div style={card}>
      <h3 style={{ margin: '0 0 4px', 'font-size': '14px' }}>🛰️ Operator Fleets</h3>
      <Resource
        value={registry}
        onPending={() => <p style={{ color: '#5d6690', margin: '0' }}>Reading the registry…</p>}
        onRejected={(err) => <p style={{ color: '#c33b4e', margin: '0' }}>Fleet unavailable: {err.message}</p>}
        onResolved={(data) => {
          const fleets = operatorFleets(data);
          const kg = fleets.reduce((sum, f) => sum + f.capacityKg, 0);
          const alongside = fleets.reduce((sum, f) => sum + f.alongside, 0);
          return (
            <>
              <p data-total style={{ margin: '0 0 8px', color: '#8b93b5' }}>
                {`${data.listVessels.length} vessels · ${formatMass(kg)} · ${alongside} alongside`}
              </p>
              <ul style={{ margin: '0', padding: '0', 'list-style': 'none' }}>
                {fleets.map((f) => (
                  <li key={f.operatorName} data-operator={f.operatorName} style={{ display: 'grid', 'grid-template-columns': '1fr auto 80px', gap: '8px', padding: '2px 0' }}>
                    <span>{f.operatorName}</span>
                    <span style={{ color: '#8b93b5', 'font-variant-numeric': 'tabular-nums' }}>{`${f.vessels} · ${formatMass(f.capacityKg)}`}</span>
                    <span style={{ color: f.alongside ? '#3fb27f' : '#5d6690', 'font-weight': 700, 'text-align': 'right' }}>
                      {f.alongside ? `${f.alongside} alongside` : 'none alongside'}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          );
        }}
      />
    </div>
  );
});

export default OperatorFleet;
