import { ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Circle, GraduationCap, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Slider } from '@/components/ui/Controls';
import { setOverride } from '@/state/actions';
import { useSim } from '@/state/SimulationContext';
import { SOURCE_COLORS } from '@/utils/colors';
import { useLearn } from './LearnContext';
import { LESSONS, type LessonControl } from './lessons';
import { QuestionBox } from './QuestionBox';
import './learn.css';

function Control({ kind }: { kind: LessonControl }) {
  const { state: s, update } = useSim();
  if (kind === 'cloud') {
    const v = Math.round((s.overrides.cloudCover ?? s.weather.cloudCover) * 100);
    return <Slider label="Cloud cover" value={v} min={0} max={100} display={`${v} %`} color={SOURCE_COLORS.pv} onChange={(x) => update(setOverride('cloudCover', x / 100))} />;
  }
  if (kind === 'wind') {
    const v = s.overrides.windSpeed ?? s.weather.windSpeed;
    return <Slider label="Wind speed" value={v} min={0} max={30} step={0.5} display={`${v.toFixed(1)} m/s`} color={SOURCE_COLORS.wind} onChange={(x) => update(setOverride('windSpeed', x))} />;
  }
  const v = s.overrides.loadMultiplier;
  return <Slider label="Demand" value={v} min={0.5} max={1.6} step={0.05} display={`× ${v.toFixed(2)}`} onChange={(x) => update(setOverride('loadMultiplier', x))} />;
}

/** The running lesson, on top of whatever page the current step happens on. */
export function LessonBar() {
  const { lesson, step, solved, finished, startLesson, go, solve, leave, close } = useLearn();
  const { state, restore } = useSim();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [mini, setMini] = useState(false);
  useEffect(() => setMini(false), [step, lesson]);
  if (!lesson) return null;
  const n = lesson.steps.length;
  const index = LESSONS.indexOf(lesson);

  if (finished) {
    const next = LESSONS[index + 1];
    return (
      <section className="lesson-bar done" aria-label="Lesson finished">
        <div className="lesson-head">
          <CheckCircle2 size={18} />
          <strong>
            Lesson {index + 1} finished: {lesson.title}
          </strong>
        </div>
        <p>You can now:</p>
        <ul className="lesson-goals">
          {lesson.goals.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
        <div className="lesson-foot">
          <button className="btn" onClick={leave}>
            Back to the learning center
          </button>
          <button className="btn" onClick={() => (close(), restore(), navigate(`/learn?tab=quizzes&quiz=${lesson.quiz}`))}>
            Take the quiz
          </button>
          {next && (
            <button className="btn primary" onClick={() => startLesson(next.id, true)}>
              Lesson {index + 2}: {next.title} <ArrowRight size={14} />
            </button>
          )}
        </div>
      </section>
    );
  }

  const s = lesson.steps[step];
  const away = pathname !== s.page;
  return (
    <section className={`lesson-bar ${mini ? 'mini' : ''}`} aria-label={`Lesson: ${lesson.title}`}>
      <div className="lesson-head">
        <GraduationCap size={18} />
        <strong>
          Lesson {index + 1}: {lesson.title}
        </strong>
        <span className="xs muted">
          step {step + 1} of {n}
        </span>
        <span className="lesson-dots" aria-hidden="true">
          {lesson.steps.map((_, i) => (
            <i key={i} className={i < step ? 'past' : i === step ? 'now' : ''} />
          ))}
        </span>
        <button className="btn icon sm ghost" aria-label={mini ? 'Show lesson text' : 'Hide lesson text'} onClick={() => setMini(!mini)}>
          {mini ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
        </button>
        <button className="btn icon sm ghost" aria-label="Leave lesson" title="Leave lesson" onClick={leave}>
          <X size={15} />
        </button>
      </div>
      {!mini && (
        <div className="lesson-body" key={`${lesson.id}-${step}`}>
          <div className="lesson-text">
            <h3>{s.title}</h3>
            <p>{s.text}</p>
            {s.question && <QuestionBox q={s.question} />}
          </div>
          {(s.watch || s.controls) && (
            <div className="lesson-side">
              {s.watch && (
                <dl>
                  {s.watch(state).map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {s.controls?.map((c) => <Control key={c} kind={c} />)}
            </div>
          )}
        </div>
      )}
      {s.task && (
        <div className={`lesson-task ${solved ? 'solved' : ''}`} role="status">
          {solved ? <CheckCircle2 size={17} /> : <Circle size={17} />}
          <span>{s.task}</span>
          {!solved && s.solve && (
            <button className="btn sm ghost" onClick={solve}>
              Do it for me
            </button>
          )}
        </div>
      )}
      <div className="lesson-foot">
        <button className="btn sm" disabled={step === 0} onClick={() => go(-1)}>
          <ArrowLeft size={14} /> Back
        </button>
        {away && (
          <button className="btn sm" onClick={() => navigate(s.page)}>
            Go to the page of this step
          </button>
        )}
        <button className={`btn sm ${solved ? 'primary' : ''}`} onClick={() => go(1)}>
          {step === n - 1 ? 'Finish' : solved ? 'Next' : 'Skip'} <ArrowRight size={14} />
        </button>
      </div>
    </section>
  );
}

/** Invitation on the control room for people who have not started learning yet. */
export function LearnInvite() {
  return (
    <div className="learn-invite">
      <GraduationCap size={18} />
      <span>
        <strong>New to microgrids?</strong> Ten short lessons explain the system step by step while it runs.
      </span>
      <Link to="/learn" className="btn sm primary">
        Open the learning center
      </Link>
    </div>
  );
}
