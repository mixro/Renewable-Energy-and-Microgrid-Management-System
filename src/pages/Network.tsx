import { Scale, Share2, Waves } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { NetworkView } from '@/components/network/NetworkView';
import { EventFeed } from '@/components/panels/EventFeed';
import { StatusBanner } from '@/components/panels/StatusBanner';
import { Card } from '@/components/ui/Card';
import { useSim } from '@/state/SimulationContext';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt } from '@/utils/format';

/** Two bars of equal length: what goes in and what comes out. */
function Balance() {
  const { state: s } = useSim();
  const f = s.flows;
  const into = [
    { l: 'Solar', v: f.pv, c: SOURCE_COLORS.pv },
    { l: 'Wind', v: f.wind, c: SOURCE_COLORS.wind },
    { l: 'Battery', v: f.batteryDischarge, c: SOURCE_COLORS.battery },
    { l: 'Utility', v: f.gridImport, c: SOURCE_COLORS.grid },
    { l: 'Diesel', v: f.diesel, c: SOURCE_COLORS.diesel },
  ];
  const out = [
    { l: 'Consumers', v: f.load, c: SOURCE_COLORS.load },
    { l: 'Battery charging', v: f.batteryCharge, c: SOURCE_COLORS.battery },
    { l: 'Export', v: f.gridExport, c: SOURCE_COLORS.grid },
    { l: 'Losses', v: f.losses, c: 'var(--st-idle)' },
  ];
  const max = Math.max(1, ...[into, out].map((r) => r.reduce((a, x) => a + x.v, 0)));
  const bar = (label: string, rows: { l: string; v: number; c: string }[]) => (
    <div className="balance-row">
      <div className="row between small">
        <strong>{label}</strong>
        <span className="mono">{fmt(rows.reduce((a, x) => a + x.v, 0))} kW</span>
      </div>
      <div className="balance-bar">
        {rows.map((x) => (
          <span key={x.l} style={{ width: `${(x.v / max) * 100}%`, background: x.c }} title={`${x.l} ${fmt(x.v)} kW`} />
        ))}
      </div>
      <div className="balance-key">
        {rows
          .filter((x) => x.v > 0.5)
          .map((x) => (
            <span key={x.l}>
              <i style={{ background: x.c }} />
              {x.l} <b className="mono">{fmt(x.v)}</b>
            </span>
          ))}
      </div>
    </div>
  );
  return (
    <div className="stack" style={{ gap: 18 }}>
      {bar('Power in', into)}
      {bar('Power out', out)}
      <p className="small secondary" style={{ margin: 0 }}>
        A network cannot store power in its wires, so both bars always have the same length. {s.bus.mode === 'grid-connected' ? 'Right now the utility closes any gap.' : s.bus.mode === 'islanded' ? `Right now the ${s.bus.formingSource === 'battery' ? 'battery' : 'diesel genset'} closes any gap.` : 'The network is dead, so both are zero.'}
      </p>
    </div>
  );
}

export default function Network() {
  const { state: s } = useSim();
  const [params, setParams] = useSearchParams();
  const part = params.get('part');
  return (
    <main className="page">
      <PageHeader description="The complete single-line diagram, from the 33 kV utility line to every consumer. Click a part to see what it does, what it is doing now and what you can operate." />
      <StatusBanner />
      <Card title="Single-line diagram" icon={<Share2 size={16} />}>
        <NetworkView part={part} onPart={(id) => setParams(id ? { part: id } : {}, { replace: true, preventScrollReset: true })} />
      </Card>
      <div className="grid cols-2">
        <Card title="Power balance at this moment" icon={<Scale size={16} />}>
          <Balance />
        </Card>
        <Card title="What the network just did" icon={<Waves size={16} />} flush>
          <div style={{ maxHeight: 260, overflowY: 'auto' }}>
            <EventFeed events={s.events} limit={12} />
          </div>
        </Card>
      </div>
    </main>
  );
}
