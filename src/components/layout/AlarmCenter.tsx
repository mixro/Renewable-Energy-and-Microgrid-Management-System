import { Bell, CheckCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { EventFeed } from '@/components/panels/EventFeed';
import { useSim } from '@/state/SimulationContext';

/** Top-bar alarm bell: unacknowledged warning/critical events with a drop-down list. */
export function AlarmCenter() {
  const { state } = useSim();
  const [open, setOpen] = useState(false);
  const [ackId, setAckId] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const alarms = state.events.filter((e) => (e.severity === 'critical' || e.severity === 'warning') && e.id > ackId);
  const critical = alarms.some((e) => e.severity === 'critical');

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div className="alarm-center" ref={ref}>
      <button
        className={`btn icon ghost bell ${alarms.length ? (critical ? 'crit' : 'warn') : ''}`}
        aria-label={`${alarms.length} unacknowledged alarms`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Bell size={17} />
        {alarms.length > 0 && <span className="bell-count">{alarms.length > 99 ? '99+' : alarms.length}</span>}
      </button>
      {open && (
        <div className="alarm-pop" role="dialog" aria-label="Active alarms">
          <div className="alarm-pop-head">
            <strong>Active alarms</strong>
            <span className="xs muted">{alarms.length} unacknowledged</span>
            <button className="btn sm ghost" disabled={!alarms.length} onClick={() => setAckId(state.eventSeq)}>
              <CheckCheck size={14} /> Acknowledge all
            </button>
          </div>
          <div className="alarm-pop-body">
            {alarms.length ? <EventFeed events={alarms} limit={12} /> : <div className="empty">No unacknowledged alarms</div>}
          </div>
          <Link to="/events" className="alarm-pop-foot" onClick={() => setOpen(false)}>
            Open sequence of events →
          </Link>
        </div>
      )}
    </div>
  );
}
