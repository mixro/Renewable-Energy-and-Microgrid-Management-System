import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { FaultsTab } from '@/learn/tabs/FaultsTab';
import { InstructorTab } from '@/learn/tabs/InstructorTab';
import { LessonsTab } from '@/learn/tabs/LessonsTab';
import { QuizzesTab } from '@/learn/tabs/QuizzesTab';
import { ResultsTab } from '@/learn/tabs/ResultsTab';
import { WordsTab } from '@/learn/tabs/WordsTab';
import '@/learn/learn.css';

const TABS = [
  { id: 'lessons', label: 'Lessons', View: LessonsTab },
  { id: 'faults', label: 'Fault finding', View: FaultsTab },
  { id: 'quizzes', label: 'Quizzes', View: QuizzesTab },
  { id: 'words', label: 'Words and formulas', View: WordsTab },
  { id: 'results', label: 'My results', View: ResultsTab },
  { id: 'instructor', label: 'Instructor', View: InstructorTab },
];

export default function Learn() {
  const [params, setParams] = useSearchParams();
  const { id: tab, View } = TABS.find((t) => t.id === params.get('tab')) ?? TABS[0];
  const tabs = useRef<HTMLDivElement>(null);
  // on a phone the row of tabs is wider than the screen
  useEffect(() => {
    const row = tabs.current;
    const on = row?.querySelector<HTMLElement>('.on');
    if (row && on) row.scrollTo({ left: on.offsetLeft - row.offsetLeft - (row.clientWidth - on.clientWidth) / 2 });
  }, [tab]);
  return (
    <main className="page">
      <PageHeader description="Learn how a renewable microgrid works, step by step, on a running system. Everything you do stays in this browser." />
      <div ref={tabs} className="learn-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={t.id === tab} className={t.id === tab ? 'on' : ''} onClick={() => setParams(t.id === 'lessons' ? {} : { tab: t.id })}>
            {t.label}
          </button>
        ))}
      </div>
      <View />
    </main>
  );
}
