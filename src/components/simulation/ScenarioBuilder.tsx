import { Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Slider } from '@/components/ui/Controls';
import { FAULTS } from '@/sim/faultInfo';
import { EVENTS, eventInfo, faultEventId, faultOfEvent, saveOwnScenario, type OwnScenario, type OwnStage } from '@/state/ownScenarios';
import { useSim } from '@/state/SimulationContext';

export const newScenario = (): OwnScenario => ({
  id: `own-${Date.now().toString(36)}`,
  title: '',
  startHour: 12,
  soc: 60,
  stages: [{ event: 'outage', part: '', value: 0, title: '', text: '', wait: 15 }],
});

/** Form for a scenario of the user's own: a normal start, then any number of faults and events. */
export function ScenarioBuilder({ start, onClose }: { start: OwnScenario; onClose: () => void }) {
  const { state: s } = useSim();
  const [o, setO] = useState(start);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollIntoView({ block: 'center' });
    box.current?.querySelector('input')?.focus({ preventScroll: true });
  }, []);
  const patch = (i: number, p: Partial<OwnStage>) => setO((x) => ({ ...x, stages: x.stages.map((st, k) => (k === i ? { ...st, ...p } : st)) }));
  const choose = (i: number, event: string) => patch(i, { event, part: faultOfEvent(event)?.parts(s)[0]?.id ?? '', value: eventInfo(event)?.value?.start ?? 0 });
  const add = () => setO((x) => ({ ...x, stages: [...x.stages, { event: 'none', part: '', value: 0, title: '', text: '', wait: 15 }] }));
  return (
    <div ref={box}>
      <Card title={start.title ? 'Change your scenario' : 'Build your own scenario'} icon={<Plus size={16} />} subtitle="It starts with normal operation. Then your stages follow one after the other. It is saved in this browser.">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveOwnScenario({ ...o, title: o.title.trim() });
            onClose();
          }}
        >
          <div className="sim-form three">
            <label className="field">
              <span className="field-label">Name</span>
              <input className="input" required pattern=".*\S.*" maxLength={60} value={o.title} placeholder="For example: Outage with a dead genset" onChange={(e) => setO({ ...o, title: e.target.value })} />
            </label>
            <label className="field">
              <span className="field-label">Starts at</span>
              <select className="input" value={o.startHour} onChange={(e) => setO({ ...o, startHour: Number(e.target.value) })}>
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </label>
            <Slider label="Battery at the start" value={o.soc} min={10} max={95} step={5} display={`${o.soc} %`} onChange={(soc) => setO({ ...o, soc })} />
          </div>
          <ol className="sim-stages">
            <li>
              <span className="small secondary">
                <strong>Stage 1</strong> Normal operation, so that students can note the readings first.
              </span>
            </li>
            {o.stages.map((st, i) => {
              const fault = faultOfEvent(st.event);
              const event = eventInfo(st.event);
              return (
                <li key={i}>
                  <div className="row between">
                    <strong>Stage {i + 2}</strong>
                    <button type="button" className="btn sm ghost" disabled={o.stages.length === 1} aria-label={`Remove stage ${i + 2}`} onClick={() => setO({ ...o, stages: o.stages.filter((_, k) => k !== i) })}>
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                  <div className="sim-form three">
                    <label className="field">
                      <span className="field-label">What happens</span>
                      <select className="input" value={st.event} onChange={(e) => choose(i, e.target.value)}>
                        <optgroup label="Equipment faults">
                          {FAULTS.map((f) => (
                            <option key={f.type} value={faultEventId(f.type)}>
                              {f.name}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Utility, weather and operation">
                          {EVENTS.map((e) => (
                            <option key={e.id} value={e.id}>
                              {e.name}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </label>
                    {fault ? (
                      <label className="field">
                        <span className="field-label">Part</span>
                        <select className="input" value={st.part} onChange={(e) => patch(i, { part: e.target.value })}>
                          {fault.parts(s).map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : event?.value ? (
                      <Slider label={event.value.label} value={st.value} min={event.value.min} max={event.value.max} step={event.value.step} display={`${st.value} ${event.value.unit}`} onChange={(value) => patch(i, { value })} />
                    ) : (
                      <span className="sim-blank" />
                    )}
                    <label className="field">
                      <span className="field-label">Minutes after the stage before</span>
                      <input className="input" type="number" required min={1} max={720} step={1} value={st.wait || ''} onChange={(e) => patch(i, { wait: Number(e.target.value) })} />
                    </label>
                    <label className="field">
                      <span className="field-label">Title (optional)</span>
                      <input className="input" maxLength={60} value={st.title} placeholder={fault?.name ?? event?.name} onChange={(e) => patch(i, { title: e.target.value })} />
                    </label>
                    <label className="field wide">
                      <span className="field-label">Explanation for the students (optional)</span>
                      <input className="input" maxLength={300} value={st.text} placeholder={fault?.effect ?? event?.effect} onChange={(e) => patch(i, { text: e.target.value })} />
                    </label>
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="row wrap">
            <button type="button" className="btn" disabled={o.stages.length >= 12} onClick={add}>
              <Plus size={14} /> Add stage
            </button>
            <button className="btn primary">
              <Save size={14} /> Save scenario
            </button>
            <button type="button" className="btn ghost" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}
