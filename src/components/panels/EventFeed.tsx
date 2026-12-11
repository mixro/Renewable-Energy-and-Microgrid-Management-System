import { AlertTriangle, CheckCircle2, Info, XOctagon } from 'lucide-react';
import type { SimEvent } from '@/sim/types';
import { formatClock } from '@/sim/time';

const ICONS = {
  success: { c: 'good', i: CheckCircle2 },
  info: { c: 'info', i: Info },
  warning: { c: 'warn', i: AlertTriangle },
  critical: { c: 'crit', i: XOctagon },
} as const;

export function EventFeed({ events, limit = 14 }: { events: SimEvent[]; limit?: number }) {
  if (!events.length) return <div className="empty">No events yet</div>;
  return (
    <div className="events" role="log" aria-live="polite">
      {events.slice(0, limit).map((e) => {
        const m = ICONS[e.severity];
        return (
          <div className="event" key={e.id}>
            <time>{formatClock(e.t)}</time>
            <m.i size={15} className={`ico ${m.c}`} aria-label={e.severity} />
            <div>
              <span className="src">{e.source}</span>
              <span className="secondary">{e.message}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
