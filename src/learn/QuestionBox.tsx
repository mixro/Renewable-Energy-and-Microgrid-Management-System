import { CheckCircle2, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { Question } from './lessons';

/** One multiple-choice question. The student may try again until it is right. */
export function QuestionBox({ q }: { q: Question }) {
  const [picked, setPicked] = useState<number[]>([]);
  const last = picked[picked.length - 1];
  const right = last === q.correct;
  return (
    <div className="question">
      <strong>{q.q}</strong>
      <div className="question-options">
        {q.options.map((o, i) => {
          const tried = picked.includes(i);
          const cls = tried ? (i === q.correct ? 'right' : 'wrong') : '';
          return (
            <button key={o} className={`option ${cls}`} disabled={right || tried} onClick={() => setPicked((p) => [...p, i])}>
              {cls === 'right' && <CheckCircle2 size={15} />}
              {cls === 'wrong' && <XCircle size={15} />}
              {o}
            </button>
          );
        })}
      </div>
      {last !== undefined && (
        <p className={right ? 'good' : 'warn'} role="status">
          {right ? q.why : 'Not quite. Look at the readings again and try another answer.'}
        </p>
      )}
    </div>
  );
}
