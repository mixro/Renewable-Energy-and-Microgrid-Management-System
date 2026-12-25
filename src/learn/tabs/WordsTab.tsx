import { BookOpen, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import { GLOSSARY } from '../glossary';

export function WordsTab() {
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
