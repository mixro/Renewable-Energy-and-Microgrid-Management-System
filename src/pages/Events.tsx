import { Download, ScrollText } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/layout/PageHeader';
import { Segmented } from '@/components/ui/Controls';
import { EventFeed } from '@/components/panels/EventFeed';
import type { Severity } from '@/sim/types';
import { formatClock, dayIndex } from '@/sim/time';
import { useSim } from '@/state/SimulationContext';

const FILTERS = ['all', 'critical', 'warning', 'success', 'info'] as const;
type Filter = (typeof FILTERS)[number];

export default function Events() {
  const { state: s } = useSim();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const events = useMemo(
    () =>
      s.events.filter(
        (e) =>
          (filter === 'all' || e.severity === (filter as Severity)) &&
          (!query || `${e.source} ${e.message}`.toLowerCase().includes(query.toLowerCase())),
      ),
    [s.events, filter, query],
  );
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    s.events.forEach((e) => (c[e.severity] = (c[e.severity] ?? 0) + 1));
    return c;
  }, [s.events]);

  const exportCsv = () => {
    const rows = [['day', 'time', 'severity', 'source', 'message'], ...s.events.map((e) => [dayIndex(e.t) + 1, formatClock(e.t, true), e.severity, e.source, e.message])];
    const csv = rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gridtwin-events.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="page">
      <PageHeader />
      <Card
        title="Sequence of events"
        icon={<ScrollText size={16} />}
        subtitle={`${s.events.length} records · ${counts.critical ?? 0} critical · ${counts.warning ?? 0} warnings`}
        actions={
          <>
            <input
              type="search"
              placeholder="Filter…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="search"
              aria-label="Filter events"
            />
            <Segmented options={FILTERS} value={filter} onChange={setFilter} />
            <button className="btn sm" onClick={exportCsv}>
              <Download size={14} /> CSV
            </button>
          </>
        }
        flush
      >
        <EventFeed events={events} limit={400} />
      </Card>
    </main>
  );
}
