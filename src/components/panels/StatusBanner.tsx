import { AlertOctagon, FlaskConical, ShieldAlert } from 'lucide-react';
import { useSim } from '@/state/SimulationContext';
import { formatDuration } from '@/sim/time';

/** Contextual banner for abnormal operating states. */
export function StatusBanner() {
  const { state: s } = useSim();
  if (s.bus.mode === 'blackout')
    return (
      <div className="banner crit" role="alert">
        <AlertOctagon size={18} />
        <span>
          <strong>Blackout.</strong> No grid-forming source is available. Diesel black start{' '}
          {s.diesels.some((d) => d.state === 'starting') ? 'in progress' : 'pending'}.
        </span>
      </div>
    );
  if (s.controls.islandCommand && s.grid.available)
    return (
      <div className="banner info" role="status">
        <ShieldAlert size={18} />
        <span>
          <strong>Planned island.</strong> The utility is healthy, but the operator keeps CB-01 open.{' '}
          {s.bus.formingSource === 'battery' ? 'BESS' : 'Diesel'} is forming the grid.
        </span>
      </div>
    );
  if (!s.grid.available || !s.grid.breakerClosed) {
    const shed = s.feeders.filter((f) => f.shed);
    return (
      <div className="banner warn" role="status">
        <ShieldAlert size={18} />
        <span>
          <strong>{s.grid.available ? 'Re-synchronising to utility' : 'Utility outage · microgrid islanded.'}</strong>{' '}
          {s.grid.available
            ? `Grid has been stable for ${formatDuration(s.grid.resyncTimerS)}; reconnecting after 5 min.`
            : `${s.bus.formingSource === 'battery' ? 'BESS' : 'Diesel'} is forming the grid.`}{' '}
          {shed.length ? `${shed.length} non-critical feeder${shed.length > 1 ? 's' : ''} shed.` : 'All loads supplied.'}
        </span>
      </div>
    );
  }
  // a guided scenario has its own bar
  if (s.scenario && !s.scenario.guided)
    return (
      <div className="banner info" role="status">
        <FlaskConical size={18} />
        <span>
          <strong>Scenario running.</strong> Follow the narrated steps in the event log.
        </span>
      </div>
    );
  return null;
}
