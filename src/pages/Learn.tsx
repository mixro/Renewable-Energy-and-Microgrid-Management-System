import { BookOpen, CheckCircle2, GraduationCap, Search } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { GLOSSARY } from '@/learn/glossary';
import { useLearn } from '@/learn/LearnContext';
import { LESSONS } from '@/learn/lessons';
import { useProgress } from '@/learn/progress';
import '@/learn/learn.css';

const TABS = [
  { id: 'lessons', label: 'Lessons' },
  { id: 'words', label: 'Words and formulas' },
] as const;

function Lessons() {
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

function Words() {
  const [q, setQ] = useState('');
  const hit = (t: string) => t.toLowerCase().includes(q.trim().toLowerCase());
  const groups = GLOSSARY.map((g) => ({ ...g, terms: g.terms.filter((t) => hit(t.term) || hit(t.text)) })).filter((g) => g.terms.length);
  return (
    <div className="stack" style={{ gap: 'var(--sp-4)' }}>
      <label className="learn-search">
        <Search size={15} />
        <input type="search" placeholder="Search a word" aria-label="Search a word" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {groups.map((g) => (
        <Card key={g.group} title={g.group} icon={<BookOpen size={16} />}>
          <dl className="words">
            {g.terms.map((t) => (
              <div key={t.term}>
                <dt>{t.term}</dt>
                <dd>
                  {t.text}
                  {t.formula && <code>{t.formula}</code>}
                  {t.page && <Link to={t.page}>See it in the system</Link>}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
      ))}
      {!groups.length && <div className="empty">No word matches “{q}”.</div>}
    </div>
  );
}

export default function Learn() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.id === params.get('tab'))?.id ?? 'lessons';
  return (
    <main className="page">
      <PageHeader description="Learn how a renewable microgrid works, step by step, on a running system. Everything you do stays in this browser." />
      <div className="learn-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={t.id === tab} className={t.id === tab ? 'on' : ''} onClick={() => setParams(t.id === 'lessons' ? {} : { tab: t.id })}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'lessons' && <Lessons />}
      {tab === 'words' && <Words />}
    </main>
  );
}
