import { TriangleAlert, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { FAULTS, faultInfo, partName } from '@/sim/faultInfo';
import { findFault, injectFault, repairFaults } from '@/sim/faults';
import { useExercise } from '@/learn/ExerciseContext';
import { useSim } from '@/state/SimulationContext';

/** Break a part of the running plant, alone or on top of a scenario. */
export function FaultPanel() {
  const { state: s, update } = useSim();
  const { exercise, phase } = useExercise();
  const [type, setType] = useState<string>(FAULTS[0].type);
  const [picked, setPicked] = useState('');
  const fault = faultInfo(type) ?? FAULTS[0];
  const parts = fault.parts(s);
  const part = parts.find((p) => p.id === picked)?.id ?? parts[0]?.id ?? '';
  const searching = !!exercise && phase !== 'result';
  return (
    <Card title="Add a fault now" icon={<TriangleAlert size={16} />} subtitle="Break any part of the running plant. You can do this during a scenario too, to combine faults.">
      {searching ? (
        <div className="empty">A fault finding exercise is running. Finish or leave it first, because this list would show the answer.</div>
      ) : (
        <>
          <div className="sim-form">
            <label className="field">
              <span className="field-label">Fault</span>
              <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
                {FAULTS.map((f) => (
                  <option key={f.type} value={f.type}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Part</span>
              <select className="input" value={part} onChange={(e) => setPicked(e.target.value)}>
                {parts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn primary" disabled={!part || !!findFault(s, fault.type, part)} onClick={() => update((x) => injectFault(x, fault.type, part))}>
              Add fault
            </button>
          </div>
          <p className="small secondary sim-note">{fault.effect}</p>
          {s.faults.length > 0 && (
            <ul className="sim-faults" aria-label="Active faults">
              {s.faults.map((f) => (
                <li key={`${f.type}-${f.target}`}>
                  <TriangleAlert size={15} />
                  <span>
                    <strong>{faultInfo(f.type)?.name}</strong> {partName(s, f.type, f.target)}
                  </span>
                  <button className="btn sm" onClick={() => update((x) => repairFaults(x, f.type, f.target))}>
                    <Wrench size={13} /> Repair
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
