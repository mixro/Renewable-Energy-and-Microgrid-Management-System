import { CheckCircle2, GraduationCap } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { useLearn } from '../LearnContext';
import { LESSONS } from '../lessons';
import { useProgress } from '../progress';

export function LessonsTab() {
  const { startLesson } = useLearn();
  const { lessons } = useProgress();
  const done = LESSONS.filter((l) => lessons[l.id]?.done).length;
  return (
    <Card title="Ten lessons on the running system" icon={<GraduationCap size={16} />} actions={<span className="small secondary">{done} of {LESSONS.length} finished</span>}>
      <div className="lesson-grid">
        {LESSONS.map((l, i) => {
          const m = lessons[l.id];
          const open = m && m.step > 0;
          return (
            <article key={l.id} className={`lesson-card ${m?.done ? 'done' : ''}`}>
              <div className="lesson-icon">
                <l.icon size={20} />
              </div>
              <div className="lesson-info">
                <div className="row between">
                  <h3>
                    Lesson {i + 1}: {l.title}
                  </h3>
                  <span className="lesson-state">
                    {m?.done ? (
                      <>
                        <CheckCircle2 size={14} /> finished
                      </>
                    ) : open ? (
                      `step ${m.step + 1} of ${l.steps.length}`
                    ) : (
                      `${l.minutes} min`
                    )}
                  </span>
                </div>
                <p>{l.summary}</p>
                <ul>
                  {l.goals.map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
                <div className="row">
                  <button className={`btn sm ${m?.done ? '' : 'primary'}`} onClick={() => startLesson(l.id, !open)}>
                    {open ? 'Continue' : m?.done ? 'Repeat lesson' : 'Start lesson'}
                  </button>
                  {open && (
                    <button className="btn sm ghost" onClick={() => startLesson(l.id, true)}>
                      Start from the beginning
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </Card>
  );
}
