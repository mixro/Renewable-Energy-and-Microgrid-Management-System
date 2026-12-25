import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, FlaskConical, Square } from 'lucide-react';
import { useState } from 'react';
import { getScenario, stageRemaining } from '@/sim/scenarios';
import { formatDuration } from '@/sim/time';
import { useSim } from '@/state/SimulationContext';
import '@/learn/learn.css';

/** Controls of a guided scenario, on top of every page so the user can look around between stages. */
export function GuidedBar() {
  const { state: s, nextStage, previousStage, canGoBack, stopScenario } = useSim();
  const [mini, setMini] = useState(false);
  const run = s.scenario;
  const sc = run?.guided ? getScenario(run.id) : undefined;
  if (!run || !sc) return null;
  const at = Math.max(0, run.nextStep - 1);
  const stage = sc.steps[at];
  const next = sc.steps[run.nextStep];
  const left = stageRemaining(s);
  return (
    <section className="lesson-bar" aria-label={`Guided scenario: ${sc.title}`}>
      <div className="lesson-head">
        <FlaskConical size={18} />
        <strong>{sc.title}</strong>
        <span className="xs muted">
          stage {at + 1} of {sc.steps.length}
        </span>
        <span className="lesson-dots" aria-hidden="true">
          {sc.steps.map((_, i) => (
            <i key={i} className={i < at ? 'past' : i === at ? 'now' : ''} />
          ))}
        </span>
        <button className="btn icon sm ghost" aria-label={mini ? 'Show stage text' : 'Hide stage text'} onClick={() => setMini(!mini)}>
          {mini ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
        </button>
      </div>
      {!mini && (
        <div className="lesson-text" role="status">
          <h3>{stage.title}</h3>
          <p>{stage.narration}</p>
          <p className="small muted">
            {left > 1
              ? `This stage plays for another ${formatDuration(left)} of plant time. “Next stage” skips ahead.`
              : 'This stage has played out. The plant now runs in real time and waits for you.'}
          </p>
        </div>
      )}
      <div className="lesson-foot">
        <button className="btn sm" disabled={!canGoBack} onClick={previousStage}>
          <ArrowLeft size={14} /> Previous stage
        </button>
        <button className="btn sm ghost" onClick={stopScenario}>
          <Square size={13} /> Stop
        </button>
        <button className="btn sm primary" onClick={nextStage}>
          {next ? `Next stage: ${next.title}` : 'Finish'} <ArrowRight size={14} />
        </button>
      </div>
    </section>
  );
}
