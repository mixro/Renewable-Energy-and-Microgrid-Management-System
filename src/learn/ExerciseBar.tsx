import { CheckCircle2, ChevronDown, ChevronUp, Lightbulb, Phone, Wrench, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { clock } from '@/utils/format';
import { FAULT_POINTS, HINT_COST, PART_NAMES } from './faultCases';
import { useExercise } from './ExerciseContext';
import './learn.css';

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return <span className="xs muted num">{clock((now - since) / 1000)}</span>;
}

/** The running fault exercise, on top of every page while the student searches. */
export function ExerciseBar() {
  const x = useExercise();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [mini, setMini] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => setMini(false), [x.exercise, x.phase]);
  const e = x.exercise;
  if (!e) return null;
  const at = x.answers.length;
  const q = x.questions[at];
  const last = at > 0 ? { q: x.questions[at - 1], pick: x.answers[at - 1] } : null;

  if (x.phase === 'result') {
    return (
      <section className="lesson-bar exercise done" aria-label="Result of the exercise">
        <div className="lesson-head">
          <CheckCircle2 size={18} />
          <strong>{x.gaveUp ? `Solution: ${e.title}` : `${x.score} of ${FAULT_POINTS} points: ${e.title}`}</strong>
          {!x.gaveUp && (
            <span className="xs muted">
              {clock(x.seconds)} min{x.hint ? `, hint −${HINT_COST}` : ''}
            </span>
          )}
          <button className="btn icon sm ghost" aria-label={mini ? 'Show the result' : 'Hide the result'} onClick={() => setMini(!mini)}>
            {mini ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          </button>
        </div>
        {!mini && (
          <>
            <dl className="diagnosis">
              {x.questions.map((it, i) => {
                const ok = x.answers[i] === it.correct;
                return (
                  <div key={it.label}>
                    <dt>
                      {!x.gaveUp && (ok ? <CheckCircle2 size={15} className="good" /> : <XCircle size={15} className="crit" />)}
                      {it.label}
                    </dt>
                    <dd>
                      <strong>{it.options[it.correct]}</strong>
                      {it.label !== 'What' && <span>{it.why}</span>}
                      {!x.gaveUp && !ok && <span className="muted">Your answer: {it.options[x.answers[i]]}</span>}
                    </dd>
                  </div>
                );
              })}
            </dl>
            {x.repaired && <p className="good">The fault is repaired. Watch how the readings return to normal.</p>}
          </>
        )}
        <div className="lesson-foot">
          <button className="btn sm" onClick={x.leave}>
            Back to the exercises
          </button>
          {pathname !== e.fault.page && (
            <button className="btn sm" onClick={() => navigate(e.fault.page)}>
              See where it shows
            </button>
          )}
          {!x.repaired && (
            <button className="btn sm primary" onClick={x.repair}>
              <Wrench size={14} /> Repair {PART_NAMES[e.target]}
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className={`lesson-bar exercise ${mini ? 'mini' : ''}`} aria-label={`Fault finding: ${e.title}`}>
      <div className="lesson-head">
        <Phone size={17} />
        <strong>{e.title}</strong>
        <Elapsed since={x.startedAt} />
        <span className="spacer" />
        <button className="btn icon sm ghost" aria-label={mini ? 'Show the call' : 'Hide the call'} onClick={() => setMini(!mini)}>
          {mini ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
        </button>
        <button className="btn icon sm ghost" aria-label="Leave the exercise" title="Leave the exercise" onClick={x.leave}>
          <X size={15} />
        </button>
      </div>
      {!mini && x.phase === 'search' && (
        <>
          <p>“{e.call}”</p>
          {x.hint && (
            <p className="hint">
              <Lightbulb size={15} /> {e.fault.hint}
            </p>
          )}
        </>
      )}
      {!mini && x.phase === 'answer' && q && (
        <div className="question" key={at}>
          {last && (
            <p className={last.pick === last.q.correct ? 'good' : 'warn'} role="status">
              {last.pick === last.q.correct ? 'Right: ' : 'Not right. The answer is: '}
              {last.q.options[last.q.correct]}.
            </p>
          )}
          <strong>
            {at + 1}. {q.q} <span className="xs muted">{q.points} points</span>
          </strong>
          <div className="question-options">
            {q.options.map((o, i) => (
              <button key={o} className={`option ${picked === i ? 'picked' : ''}`} aria-pressed={picked === i} onClick={() => setPicked(i)}>
                {o}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="lesson-foot">
        {x.phase === 'search' ? (
          <>
            {!x.hint && (
              <button className="btn sm" onClick={x.showHint}>
                <Lightbulb size={14} /> Hint (−{HINT_COST} points)
              </button>
            )}
            <button className="btn sm ghost" onClick={x.giveUp}>
              Give up without marks
            </button>
            <button className="btn sm primary" onClick={() => x.setPhase('answer')}>
              I know what is wrong
            </button>
          </>
        ) : (
          <>
            {at === 0 && (
              <button className="btn sm" onClick={() => (setPicked(null), x.setPhase('search'))}>
                Look again
              </button>
            )}
            <button className="btn sm primary" disabled={picked === null} onClick={() => (x.answer(picked!), setPicked(null))}>
              Answer
            </button>
          </>
        )}
      </div>
    </section>
  );
}
