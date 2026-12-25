import { Copy, Download, EyeOff, FolderOpen, KeyRound, Play, Users } from 'lucide-react';
import { useRef, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { downloadText } from '@/utils/download';
import { fmt } from '@/utils/format';
import { useExercise } from '../ExerciseContext';
import { decodeExercise, encodeExercise } from '../exerciseCode';
import { FAULT_CASES, PART_NAMES, getFaultCase } from '../faultCases';
import { LESSONS } from '../lessons';
import { parseResultsFile, summarise, type Progress } from '../progress';
import { QUIZZES } from '../quizzes';

function HideFault() {
  const { start } = useExercise();
  const [type, setType] = useState(FAULT_CASES[0].type as string);
  const fault = getFaultCase(type) ?? FAULT_CASES[0];
  const [target, setTarget] = useState(fault.targets[0]);
  const [title, setTitle] = useState(fault.title);
  const [call, setCall] = useState(fault.call);
  const [copied, setCopied] = useState(false);
  const code = encodeExercise({ type, target, title: title.trim() || fault.title, call: call.trim() || fault.call });
  const choose = (next: string) => {
    const c = getFaultCase(next);
    if (!c) return;
    setType(c.type);
    setTarget(c.targets[0]);
    setTitle(c.title);
    setCall(c.call);
    setCopied(false);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      /* no clipboard access: the code can still be selected by hand */
    }
  };
  const edit = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    setCopied(false);
  };
  return (
    <Card title="Hide a fault for your class" icon={<EyeOff size={16} />} subtitle="Choose what breaks and write the call. Then start it on this computer, or give the code to your students.">
      <div className="learn-form">
        <label className="field">
          <span className="field-label">Fault</span>
          <select className="input" value={type} onChange={(e) => choose(e.target.value)}>
            {FAULT_CASES.map((c) => (
              <option key={c.type} value={c.type}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Part</span>
          <select className="input" value={target} onChange={edit(setTarget)}>
            {fault.targets.map((t) => (
              <option key={t} value={t}>
                {PART_NAMES[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Title the students see</span>
          <input className="input" maxLength={80} value={title} onChange={edit(setTitle)} />
        </label>
        <label className="field wide">
          <span className="field-label">The call of the operator</span>
          <textarea className="input" rows={3} maxLength={400} value={call} onChange={edit(setCall)} />
        </label>
        <label className="field wide">
          <span className="field-label">Exercise code</span>
          <textarea className="input mono" rows={3} readOnly value={code} onFocus={(e) => e.target.select()} />
        </label>
      </div>
      <div className="learn-actions">
        <button className="btn primary" onClick={copy}>
          <Copy size={14} /> {copied ? 'Copied' : 'Copy code'}
        </button>
        <button
          className="btn"
          onClick={() => {
            const e = decodeExercise(code);
            if (e) start(e);
          }}
        >
          <Play size={14} /> Start it on this computer
        </button>
        <span className="small secondary">Students paste the code in the tab Fault finding.</span>
      </div>
    </Card>
  );
}

interface Row {
  file: string;
  p: Progress;
}

const cell = (v: string | number) => {
  const s = String(v);
  // a spreadsheet would run text that starts like a formula
  const safe = typeof v === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};
const mark = (v: number | null) => (v === null ? '' : Math.round(v));

function ClassResults() {
  const [rows, setRows] = useState<Row[]>([]);
  const [bad, setBad] = useState<string[]>([]);
  const picker = useRef<HTMLInputElement>(null);
  const open = async (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])];
    // the same file can be opened again after a change
    input.value = '';
    const read = await Promise.all(files.map(async (f) => ({ file: f.name, p: parseResultsFile(await f.text()) })));
    setBad(read.filter((r) => !r.p).map((r) => r.file));
    const good = read.filter((r): r is Row => r.p !== null);
    setRows((old) => [...old.filter((o) => !good.some((g) => g.file === o.file)), ...good].sort((a, b) => a.p.student.name.localeCompare(b.p.student.name)));
  };
  const save = () => {
    const head = ['Name', 'Student number', 'Class', 'Lessons finished', 'Faults tried', 'Fault mark %', 'Quizzes taken', 'Quiz mark %'];
    const body = rows.map(({ p }) => {
      const s = summarise(p);
      return [p.student.name, p.student.number, p.student.group, s.lessons, s.faults, mark(s.faultMark), s.quizzes, mark(s.quizMark)];
    });
    downloadText('microgrid-class-results.csv', `\uFEFF${[head, ...body].map((r) => r.map(cell).join(',')).join('\r\n')}`, 'text/csv');
  };
  return (
    <Card title="Results of your class" icon={<Users size={16} />} subtitle="Open the results files that your students saved. The files stay on this computer.">
      <div className="learn-actions" style={{ marginTop: 0 }}>
        <button className="btn primary" onClick={() => picker.current?.click()}>
          <FolderOpen size={14} /> Open results files
        </button>
        <input ref={picker} type="file" accept=".json,application/json" multiple hidden onChange={(e) => open(e.target)} />
        <button className="btn" disabled={!rows.length} onClick={save}>
          <Download size={14} /> Save class list (CSV)
        </button>
        {rows.length > 0 && (
          <button className="btn ghost" onClick={() => (setRows([]), setBad([]))}>
            Clear the list
          </button>
        )}
      </div>
      {bad.length > 0 && (
        <p className="learn-error" role="alert">
          Not a results file: {bad.join(', ')}
        </p>
      )}
      {rows.length > 0 && (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Name</th>
                <th>Number</th>
                <th>Class</th>
                <th className="num">Lessons</th>
                <th className="num">Faults tried</th>
                <th className="num">Fault mark</th>
                <th className="num">Quizzes</th>
                <th className="num">Quiz mark</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ file, p }) => {
                const s = summarise(p);
                return (
                  <tr key={file}>
                    <td>{p.student.name || file}</td>
                    <td>{p.student.number}</td>
                    <td>{p.student.group}</td>
                    <td className="num mono">
                      {s.lessons} / {LESSONS.length}
                    </td>
                    <td className="num mono">{s.faults}</td>
                    <td className="num mono">{s.faultMark === null ? '–' : `${fmt(s.faultMark)} %`}</td>
                    <td className="num mono">
                      {s.quizzes} / {QUIZZES.length}
                    </td>
                    <td className="num mono">{s.quizMark === null ? '–' : `${fmt(s.quizMark)} %`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function Answers() {
  const [show, setShow] = useState(false);
  return (
    <Card
      title="Answers"
      icon={<KeyRound size={16} />}
      subtitle="This page has no password, so keep the answers closed while students can see the screen."
      actions={
        <button className="btn sm" aria-expanded={show} onClick={() => setShow(!show)}>
          {show ? 'Hide answers' : 'Show answers'}
        </button>
      }
    >
      {show && (
        <div className="learn-answers">
          <h3>Fault finding</h3>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Exercise</th>
                  <th>Fault</th>
                  <th>How to recognise it</th>
                  <th>First action</th>
                </tr>
              </thead>
              <tbody>
                {FAULT_CASES.map((c) => (
                  <tr key={c.type}>
                    <td>{c.title}</td>
                    <td>
                      <strong>{c.name}</strong>
                      <br />
                      {c.targets.map((t) => PART_NAMES[t]).join(', ')}
                    </td>
                    <td>{c.why}</td>
                    <td>{c.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {QUIZZES.map((q) => (
            <div key={q.id}>
              <h3>Quiz: {q.title}</h3>
              <ol>
                {q.questions.map((x) => (
                  <li key={x.q}>
                    {x.q} <strong>{x.right}</strong>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function InstructorTab() {
  return (
    <>
      <HideFault />
      <ClassResults />
      <Answers />
    </>
  );
}
