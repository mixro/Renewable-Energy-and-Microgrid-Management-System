import { AlertTriangle, CheckCircle2, CircleDashed, Info, PauseCircle, XOctagon, Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ComponentStatus } from '@/sim/types';

export type Tone = 'good' | 'warn' | 'crit' | 'info' | 'idle';

export function Badge({ tone, children, icon, live }: { tone: Tone; children: ReactNode; icon?: ReactNode; live?: boolean }) {
  return (
    <span className={`badge ${tone}`}>
      {live ? <span className="pulse" /> : icon}
      {children}
    </span>
  );
}

const STATUS_META: Record<ComponentStatus, { tone: Tone; label: string; icon: ReactNode }> = {
  online: { tone: 'good', label: 'Online', icon: <CheckCircle2 /> },
  standby: { tone: 'idle', label: 'Standby', icon: <PauseCircle /> },
  offline: { tone: 'idle', label: 'Offline', icon: <CircleDashed /> },
  fault: { tone: 'crit', label: 'Fault', icon: <XOctagon /> },
  curtailed: { tone: 'warn', label: 'Curtailed', icon: <AlertTriangle /> },
  stopped: { tone: 'warn', label: 'Stopped', icon: <Info /> },
};

/** Status chip: colour is always paired with an icon and a word. */
export function StatusBadge({ status, label }: { status: ComponentStatus; label?: string }) {
  const m = STATUS_META[status];
  return (
    <Badge tone={m.tone} icon={m.icon}>
      {label ?? m.label}
    </Badge>
  );
}

export function LiveBadge({ children }: { children: ReactNode }) {
  return (
    <Badge tone="good" icon={<Zap />} live>
      {children}
    </Badge>
  );
}
