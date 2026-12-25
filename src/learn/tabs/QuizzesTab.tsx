import { ArrowLeft, CheckCircle2, ListChecks, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import { updateProgress, useProgress } from '../progress';
import { QUIZZES, getQuiz, quizForAttempt, type Quiz } from '../quizzes';

function Attempt({ quiz, onAgain, onClose }: { quiz: Quiz; onAgain: () => void; onClose: () => void }) {
  const questions = useMemo(() => quizForAttempt(quiz, String(Math.random())), [quiz]);
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [done, setDone] = useState(false);
  const right = questions.filter((q, i) => picks[i] === q.correct).length;
  const open = questions.length - Object.keys(picks).length;
  const check = () => {
    setDone(true);
    updateProgress((p) => ({ ...p, quizzes: [...p.quizzes, { id: quiz.id, at: new Date().toISOString(), right, of: questions.length }] }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  return (
    <Card
      title={quiz.title}
      subtitle={quiz.about}
      icon={<ListChecks size={16} />}
      actions={
        <button className="btn sm ghost" onClick={onClose}>
          <ArrowLeft size={14} /> All quizzes
        </button>
      }
    >
      {done && (
        <div className="quiz-result" role="status">
          <strong>
            {right} of {questions.length} right
          </strong>
          <span>{right === questions.length ? 'You know this subject.' : 'Read the explanations below, then try again. Your best result counts.'}</span>
          <button className="btn sm primary" onClick={onAgain}>
            Try again
          </button>
        </div>
      )}
      <ol className="quiz">
        {questions.map((q, i) => (
          <li key={q.q} className="question">
            <strong>
              {i + 1}. {q.q}
            </strong>
            <div className="question-options">
              {q.options.map((o, k) => {
                const cls = done ? (k === q.correct ? 'right' : picks[i] === k ? 'wrong' : '') : picks[i] === k ? 'picked' : '';
                return (
                  <button key={o} className={`option ${cls}`} aria-pressed={picks[i] === k} disabled={done} onClick={() => setPicks((p) => ({ ...p, [i]: k }))}>
                    {cls === 'right' && <CheckCircle2 size={15} />}
                    {cls === 'wrong' && <XCircle size={15} />}
                    {o}
                  </button>
                );
              })}
            </div>
            {done && <p className="secondary">{q.why}</p>}
          </li>
        ))}
      </ol>
      {!done && (
        <div className="row">
          <button className="btn primary" disabled={open > 0} onClick={check}>
            Check my answers
          </button>
          {open > 0 && <span className="small secondary">{open === 1 ? '1 question is still open' : `${open} questions are still open`}</span>}
        </div>
      )}
    </Card>
  );
}

export function QuizzesTab() {
  const [params, setParams] = useSearchParams();
  const { quizzes } = useProgress();
  const [round, setRound] = useState(0);
  const quiz = getQuiz(params.get('quiz'));
  if (quiz) return <Attempt key={`${quiz.id}-${round}`} quiz={quiz} onAgain={() => setRound(round + 1)} onClose={() => setParams({ tab: 'quizzes' })} />;
  const best = (id: string) => {
    const own = quizzes.filter((q) => q.id === id);
    return own.length ? own.reduce((a, b) => (b.right > a.right ? b : a)) : null;
  };
  return (
    <Card title="Eight quizzes, five questions each" icon={<ListChecks size={16} />} actions={<span className="small secondary">{QUIZZES.filter((q) => best(q.id)).length} of {QUIZZES.length} taken</span>}>
      <div className="lesson-grid">
        {QUIZZES.map((q) => {
          const top = best(q.id);
          return (
            <article key={q.id} className={`lesson-card ${top ? 'done' : ''}`}>
              <div className="lesson-info">
                <div className="row between">
                  <h3>{q.title}</h3>
                  {top && (
                    <span className="lesson-state">
                      <CheckCircle2 size={14} /> best {top.right} of {top.of}
                    </span>
                  )}
                </div>
                <p>{q.about}</p>
                <div className="row">
                  <button className={`btn sm ${top ? '' : 'primary'}`} onClick={() => setParams({ tab: 'quizzes', quiz: q.id })}>
                    {top ? 'Take it again' : 'Start quiz'}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </Card>
  );
}
