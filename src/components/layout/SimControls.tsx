import { Pause, Play, RotateCcw } from 'lucide-react';
import { formatClock, formatDate } from '@/sim/time';
import { SPEEDS, useSim } from '@/state/SimulationContext';
import { Badge } from '@/components/ui/Badge';
import { Segmented } from '@/components/ui/Controls';

const speedLabel = (s: number) => (s === 1 ? '1×' : s < 3600 ? `${s / 60}m/s` : '1h/s');

export function SimControls() {
  const { state, running, setRunning, speed, setSpeed, reset } = useSim();
  const mode = state.bus.mode;
  return (
    <div className="simbar">
      <span className="hide-sm">
        {mode === 'grid-connected' ? (
          <Badge tone="good" live>
            Grid-connected
          </Badge>
        ) : mode === 'islanded' ? (
          <Badge tone="warn" live>
            Islanded
          </Badge>
        ) : (
          <Badge tone="crit" live>
            Blackout
          </Badge>
        )}
      </span>
      <span className="hide-sm">
        <Segmented options={SPEEDS} value={speed} onChange={setSpeed} format={speedLabel} />
      </span>
      <button className="btn icon" onClick={() => setRunning(!running)} aria-label={running ? 'Pause simulation' : 'Run simulation'} title={running ? 'Pause' : 'Run'}>
        {running ? <Pause size={16} /> : <Play size={16} />}
      </button>
      <button className="btn icon ghost hide-sm" onClick={reset} aria-label="Reset simulation" title="Reset simulation">
        <RotateCcw size={16} />
      </button>
      <div className="clock" aria-live="off">
        <span className="time">{formatClock(state.t, speed <= 60)}</span>
        <span className="date">{formatDate(state.t)}</span>
      </div>
    </div>
  );
}
