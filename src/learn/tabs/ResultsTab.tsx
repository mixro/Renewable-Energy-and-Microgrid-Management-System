import { Download, Printer, Trash2, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { downloadText } from '@/utils/download';
import { clock, fmt } from '@/utils/format';
import { LESSONS } from '../lessons';
import { clearProgress, summarise, toResultsFile, updateProgress, useProgress, type Student } from '../progress';
import { QUIZZES, getQuiz } from '../quizzes';

const FIELDS: { key: keyof Student; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'number', label: 'Student number' },
  { key: 'group', label: 'Class' },
];
const day = (iso: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const percent = (v: number | null) => (v === null ? '–' : `${fmt(v)} %`);

export function ResultsTab() {
  const p = useProgress();
  const [sure, setSure] = useState(false);
  const sum = summarise(p);
  const empty = !sum.lessons && !p.faults.length && !p.quizzes.length;
  const save = () => {
    const who = (p.student.name || p.student.number).split(/[^\p{L}\p{N}]+/u).filter(Boolean).join('-') || 'student';
    downloadText(`microgrid-results-${who}.json`, toResultsFile(p), 'application/json');
  };
  return (
    <>
      <Card title="Who are you?" icon={<UserRound size={16} />} subtitle="These details go into the results file for your instructor. They are stored only in this browser.">
        <div className="learn-form">
          {FIELDS.map((f) => (
            <label key={f.key} className="field">
              <span className="field-label">{f.label}</span>
              <input className="input" value={p.student[f.key]} onChange={(e) => updateProgress((x) => ({ ...x, student: { ...x.student, [f.key]: e.target.value } }))} />
            </label>
          ))}
        </div>
      </Card>
      <Card title="My results" icon={<Download size={16} />}>
        <div className="learn-sums">
          <div>
            <strong>
              {sum.lessons} of {LESSONS.length}
            </strong>
            <span>lessons finished</span>
          </div>
          <div>
            <strong>{percent(sum.faultMark)}</strong>
            <span>
              average of my best fault finding results, {sum.faults === 1 ? '1 exercise' : `${sum.faults} exercises`} tried
            </span>
          </div>
          <div>
            <strong>{percent(sum.quizMark)}</strong>
            <span>
              average of my best quiz results, {sum.quizzes} of {QUIZZES.length} taken
            </span>
          </div>
        </div>
        {empty ? (
          <div className="empty">Nothing here yet. Finish a lesson, find a fault or take a quiz.</div>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>What</th>
                  <th>Date</th>
                  <th className="num">Result</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {LESSONS.flatMap((l) => {
                  const done = p.lessons[l.id]?.done;
                  return done
                    ? [
                        <tr key={l.id}>
                          <td>Lesson: {l.title}</td>
                          <td>{day(done)}</td>
                          <td className="num">finished</td>
                          <td />
                        </tr>,
                      ]
                    : [];
                })}
                {p.faults.map((f) => (
                  <tr key={f.at}>
                    <td>Fault: {f.title}</td>
                    <td>{day(f.at)}</td>
                    <td className="num mono">
                      {f.score} / {f.max}
                    </td>
                    <td>
                      {clock(f.seconds)} min{f.hint ? ', with a hint' : ''}
                    </td>
                  </tr>
                ))}
                {p.quizzes.map((q) => (
                  <tr key={q.at}>
                    <td>Quiz: {getQuiz(q.id)?.title ?? q.id}</td>
                    <td>{day(q.at)}</td>
                    <td className="num mono">
                      {q.right} / {q.of}
                    </td>
                    <td />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="learn-actions">
          <button className="btn primary" disabled={empty} onClick={save}>
            <Download size={14} /> Save results file
          </button>
          <button className="btn" disabled={empty} onClick={() => window.print()}>
            <Printer size={14} /> Print
          </button>
          {sure ? (
            <>
              <span className="small">Delete all results and your details from this browser?</span>
              <button className="btn danger" onClick={() => (clearProgress(), setSure(false))}>
                Delete
              </button>
              <button className="btn ghost" onClick={() => setSure(false)}>
                Keep them
              </button>
            </>
          ) : (
            <button className="btn ghost" onClick={() => setSure(true)}>
              <Trash2 size={14} /> Delete my results
            </button>
          )}
        </div>
      </Card>
    </>
  );
}
