import { CheckCircle2, KeyRound, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { builtIn, useExercise } from '../ExerciseContext';
import { decodeExercise } from '../exerciseCode';
import { FAULT_CASES, FAULT_POINTS, HINT_COST } from '../faultCases';
import { useProgress } from '../progress';

const LEVELS = { 1: 'easy', 2: 'medium', 3: 'hard' } as const;

export function FaultsTab() {
  const { start } = useExercise();
  const { faults } = useProgress();
  const [code, setCode] = useState('');
  const [bad, setBad] = useState(false);
  const best = (id: string) => {
    const own = faults.filter((f) => f.id === id);
    return own.length ? Math.max(...own.map((f) => f.score)) : null;
  };
  const done = FAULT_CASES.filter((c) => best(c.type) !== null).length;
  const startCode = () => {
    const e = decodeExercise(code);
    setBad(!e);
    if (e) start(e);
  };
  return (
    <>
      <Card title="Find the fault" icon={<Wrench size={16} />} actions={<span className="small secondary">{done} of {FAULT_CASES.length} tried</span>}>
        <p className="learn-intro">
          Something in the plant is broken. You get a call from the operator, then you search with the same pages a real operator uses. When you are sure, answer three questions: where the fault is (40 points), what it is (40 points) and what you do first (20 points). Only
          the first answer counts, and a hint costs {HINT_COST} points. The faulty part can be a different one each time.
        </p>
        <div className="lesson-grid">
          {FAULT_CASES.map((c) => {
            const top = best(c.type);
            return (
              <article key={c.type} className={`lesson-card ${top !== null ? 'done' : ''}`}>
                <div className="lesson-info">
                  <div className="row between">
                    <h3>{c.title}</h3>
                    <span className="lesson-state">
                      {top === null ? (
                        LEVELS[c.level]
                      ) : (
                        <>
                          <CheckCircle2 size={14} /> best {top} of {FAULT_POINTS}
                        </>
                      )}
                    </span>
                  </div>
                  <p>“{c.call}”</p>
                  <div className="row">
                    <button
                      className={`btn sm ${top === null ? 'primary' : ''}`}
                      onClick={() => {
                        const e = builtIn(c.type);
                        if (e) start(e);
                      }}
                    >
                      {top === null ? 'Take the call' : 'Try again'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </Card>
      <Card title="Exercise from your instructor" icon={<KeyRound size={16} />}>
        <form
          className="learn-code"
          onSubmit={(e) => {
            e.preventDefault();
            startCode();
          }}
        >
          <input className="input" placeholder="Paste the code, it starts with MG1-" aria-label="Exercise code" value={code} onChange={(e) => (setCode(e.target.value), setBad(false))} />
          <button className="btn primary" disabled={!code.trim()}>
            Start
          </button>
        </form>
        {bad && (
          <p className="learn-error" role="alert">
            This code is not complete. Copy the whole code from your instructor and paste it again.
          </p>
        )}
      </Card>
    </>
  );
}
