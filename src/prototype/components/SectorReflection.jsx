import { useEffect, useId, useRef, useState } from 'react';
import AnimatedBeacon from '../../components/beacon/AnimatedBeacon';
import { readSectorCheckIn, readSectorReflection, saveSectorCheckIn, saveSectorReflection } from '../utils/sectorReflection';

export const MOODS = [['😄', 'Proud'], ['😊', 'Happy'], ['🤩', 'Excited'], ['😐', 'Neutral'], ['😕', 'Confused'],
  ['😟', 'Frustrated'], ['😰', 'Worried'], ['😴', 'Bored'], ['—', 'Prefer not to say']];

const QUESTIONS = ['I feel confident using numbers and data to solve problems.', 'I felt nervous when working with numbers and data.',
  'I enjoyed solving problems in this sector.', 'When a problem was difficult, I wanted to keep trying.',
  'I can see how these skills are useful in real life.', 'I see myself as someone who can work with numbers and data.',
  'I felt capable of making my own decisions using data.', 'I could connect the problems in this sector to my life or community.',
  'Beacon’s guidance helped me when I needed it.', 'I would like to learn more about careers related to this sector.'];
const SCALE = ['Strongly disagree', 'Disagree', 'Neither agree nor disagree', 'Agree', 'Strongly agree'];
const OPTIONS = [...SCALE.map((label, index) => [String(index + 1), String(index + 1), label]), ['na', 'N/A', 'Not applicable / prefer not to answer']];
const FEEDBACK_LIMIT = 1000;

function MoodPicker({ value, onChange, labelledBy, compact, allowClear }) {
  return <div className={`sx-moods${compact ? ' sx-moods-wide' : ''}`} role="group" aria-labelledby={labelledBy}>
    {MOODS.map(([emoji, name]) => <button type="button" key={name} className="sx-choice" aria-pressed={value === name}
      onClick={() => onChange(allowClear && value === name ? null : name)}>
      <span className="sx-emoji" aria-hidden="true">{emoji}</span>{name}
    </button>)}
  </div>;
}

// Shown before the sector is complete until the student saves a check-in; once saved it is not shown again.
export function SectorEntryCheckIn({ userId, sector, identity }) {
  const [saved, setSaved] = useState(() => Boolean(readSectorCheckIn(userId, sector.id)));
  const [mood, setMood] = useState(null);
  const headingId = useId();
  if (saved) return null;
  const save = () => {
    saveSectorCheckIn(userId, sector.id, { mood });
    setSaved(true);
  };
  return <section className="sx-panel" aria-labelledby={headingId}>
    <div className="sx-entry-head">
      <AnimatedBeacon identity={identity} className="sx-entry-beacon" state="listen" />
      <div><div className="sx-eyebrow">Beacon · Sector check-in</div>
        <h2 id={headingId}>How are you feeling before starting your work in this sector?</h2>
        <p className="sx-muted">Choose one feeling. There is no right or wrong answer.</p></div>
    </div>
    <MoodPicker value={mood} onChange={setMood} labelledBy={headingId} compact />
    <div className="sx-entry-actions">
      <button type="button" className="sx-btn primary" disabled={!mood} onClick={save}>Save check-in</button>
    </div>
  </section>;
}

// Optional end-of-sector reflection with Beacon, styled like the entry check-in.
// The rating statements are asked one at a time; responses never affect the score.
export function SectorCheckOutReflection({ userId, sector, identity, total }) {
  const [stored] = useState(() => readSectorReflection(userId, sector.id));
  const [result, setResult] = useState(stored ? (stored.skipped ? 'skipped' : 'submitted') : null);
  const [mood, setMood] = useState(stored?.mood || null);
  const [answers, setAnswers] = useState(stored?.answers || {});
  const [feedback, setFeedback] = useState(stored?.feedback || '');
  const [step, setStep] = useState(0);
  const focusTarget = useRef(null);
  const moved = useRef(false);
  const headingId = useId();
  const questionId = useId();
  const answered = Object.keys(answers).length;
  const steps = QUESTIONS.length + 1;
  const onFeedback = step === QUESTIONS.length;

  // Move focus to the new question (or result) only after the student acts, never on first render.
  useEffect(() => { if (moved.current) focusTarget.current?.focus({ preventScroll: true }); }, [step, result]);

  const go = next => { moved.current = true; setStep(next); };
  const answer = value => { setAnswers(current => ({ ...current, [step]: value })); go(step + 1); };
  const finish = skipped => {
    saveSectorReflection(userId, sector.id, skipped ? { skipped: true } : { skipped: false, mood, answers, feedback });
    if (skipped) { setMood(null); setAnswers({}); setFeedback(''); }
    moved.current = true;
    setResult(skipped ? 'skipped' : 'submitted');
  };
  const reopen = () => { moved.current = true; setStep(0); setResult(null); };

  return <section className="sx-panel sx-reflect" aria-labelledby={headingId}>
    <div className="sx-entry-head">
      <AnimatedBeacon identity={identity} className="sx-entry-beacon" state="listen" />
      <div><div className="sx-eyebrow">Beacon · Sector check-out · Optional</div>
        {result ? <>
          <h2 id={headingId} tabIndex={-1} ref={focusTarget}>{result === 'skipped' ? 'Reflection skipped' : 'Thank you for sharing your experience!'}</h2>
          <p className="sx-muted">{result === 'skipped' ? 'Your progress is unchanged. You can continue your Scalaris journey.'
            : `Your experience matters. Your reflection is saved on this device.`}</p>
        </> : <>
          <h2 id={headingId}>How are you feeling now that you’ve finished {sector.name}?</h2>
          <p className="sx-muted">You completed all {total} missions. Choose one feeling, then answer a few quick questions.
            There are no right or wrong answers, and your responses will not affect your score. About 90 seconds.</p>
        </>}
      </div>
    </div>

    {result ? <div className="sx-entry-actions">
      <button type="button" className="sx-btn" onClick={reopen}>{result === 'skipped' ? 'Answer the reflection' : 'Edit my reflection'}</button>
    </div> : <>
      <MoodPicker value={mood} onChange={setMood} labelledBy={headingId} compact allowClear />

      <div className="sx-stepper">
        <div className="sx-section-head">
          <h3>Your experience in {sector.name}</h3>
          <small aria-live="polite">{onFeedback ? 'Last step' : `Question ${step + 1} of ${QUESTIONS.length}`}</small>
        </div>
        <div className="sx-track" role="progressbar" aria-label="Reflection progress" aria-valuemin="0" aria-valuemax={steps} aria-valuenow={step}>
          <span style={{ width: `${(step / steps) * 100}%` }} /></div>

        {onFeedback ? <div className="sx-step">
          <label className="sx-step-question" htmlFor={`${questionId}-feedback`}>What is one thing we could change to make this sector better for you?</label>
          <textarea id={`${questionId}-feedback`} ref={focusTarget} className="sx-textarea" maxLength={FEEDBACK_LIMIT} value={feedback}
            onChange={event => setFeedback(event.target.value)} placeholder="Share your thoughts (optional)" />
          <small className="sx-muted">{feedback.length} / {FEEDBACK_LIMIT}</small>
          <div className="sx-step-nav">
            <button type="button" className="sx-btn" onClick={() => go(step - 1)}>Back</button>
            <button type="button" className="sx-btn primary" onClick={() => finish(false)}>Submit reflection</button>
          </div>
        </div> : <div className="sx-step" key={step}>
          <p className="sx-step-question" id={questionId} tabIndex={-1} ref={focusTarget}>{step + 1}. {QUESTIONS[step]}</p>
          <div className="sx-likert" role="group" aria-labelledby={questionId}>
            {OPTIONS.map(([value, text, label]) => <button type="button" key={value} className="sx-choice sx-likert-option"
              aria-pressed={answers[step] === value} aria-label={label} onClick={() => answer(value)}>
              <strong aria-hidden="true">{text}</strong><small aria-hidden="true">{value === 'na' ? 'Not applicable' : label}</small>
            </button>)}
          </div>
          <div className="sx-step-nav">
            <button type="button" className="sx-btn" disabled={step === 0} onClick={() => go(step - 1)}>Back</button>
            <button type="button" className="sx-btn" onClick={() => go(step + 1)}>{answers[step] ? 'Next' : 'Skip question'}</button>
          </div>
        </div>}
      </div>

      <div className="sx-reflect-footer">
        <small className="sx-muted">{answered} of {QUESTIONS.length} answered</small>
        <button type="button" className="sx-btn" onClick={() => finish(true)}>Skip reflection</button>
      </div>
    </>}
  </section>;
}
