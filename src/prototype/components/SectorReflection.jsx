import { useEffect, useId, useRef, useState } from 'react';
import AnimatedBeacon from '../../components/beacon/AnimatedBeacon';
import { loadSectorReflections, saveSectorCheckIn, saveSectorReflection } from '../utils/sectorReflection';
import { moodReflection } from '../utils/moodReflection';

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

// Loads this student's saved check-in and check-out for the sector. status: loading | ready | error.
function useSavedReflections(userId, sectorId) {
  const [state, setState] = useState({ status: 'loading', saved: null });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setState({ status: 'loading', saved: null });
    loadSectorReflections(userId, sectorId)
      .then(saved => { if (active) setState({ status: 'ready', saved }); })
      .catch(() => { if (active) setState({ status: 'error', saved: null }); });
    return () => { active = false; };
  }, [userId, sectorId, attempt]);
  return [state, () => setAttempt(value => value + 1)];
}

// Shown before the sector is complete until the student saves a check-in; once saved it is not shown again.
// If the saved check-in cannot be loaded, the form is shown: saving again only replaces the earlier answer.
export function SectorEntryCheckIn({ userId, sector, identity }) {
  const [state] = useSavedReflections(userId, sector.id);
  const [saved, setSaved] = useState(false);
  const [mood, setMood] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const headingId = useId();
  if (state.status === 'loading' || saved || state.saved?.checkIn) return null;
  const save = async () => {
    setSaving(true); setError('');
    try { await saveSectorCheckIn(sector.id, mood); setSaved(true); }
    catch (failure) { setError(failure.message || 'Your check-in could not be saved. Try again.'); }
    finally { setSaving(false); }
  };
  return <section className="sx-panel" aria-labelledby={headingId}>
    <div className="sx-entry-head">
      <AnimatedBeacon identity={identity} className="sx-entry-beacon" state="listen" />
      <div><div className="sx-eyebrow">Beacon · Sector check-in</div>
        <h2 id={headingId}>How are you feeling before starting your work in this sector?</h2>
        <p className="sx-muted">Choose one feeling. There is no right or wrong answer.</p></div>
    </div>
    <MoodPicker value={mood} onChange={value => { setMood(value); setError(''); }} labelledBy={headingId} compact />
    {error && <p className="sx-summary-error" role="alert">{error}</p>}
    <div className="sx-entry-actions">
      <button type="button" className="sx-btn primary" disabled={!mood || saving} aria-busy={saving} onClick={save}>{saving ? 'Saving…' : 'Save check-in'}</button>
    </div>
  </section>;
}

// Required end-of-sector reflection with Beacon, styled like the entry check-in.
export function SectorCheckOutReflection(props) {
  const [state, retry] = useSavedReflections(props.userId, props.sector.id);
  const headingId = useId();
  if (state.status === 'loading') return null;
  if (state.status === 'error') return <section className="sx-panel sx-reflect" aria-labelledby={headingId}>
    <div className="sx-eyebrow">Beacon · Sector check-out</div>
    <h2 id={headingId}>Your reflection could not be loaded</h2>
    <p className="sx-muted">Check your connection, then try again.</p>
    <div className="sx-entry-actions"><button type="button" className="sx-btn" onClick={retry}>Try again</button></div>
  </section>;
  return <CheckOutForm {...props} stored={state.saved.checkOut} checkIn={state.saved.checkIn} />;
}

function MoodReflection({ before, after }) {
  const headingId = useId();
  const reflection = moodReflection(before, after);
  if (!reflection) return null;
  return <section className="sx-mood-reflection" aria-labelledby={headingId}>
    <h3 id={headingId}>{reflection.title}</h3>
    <div className="sx-mood-journey">
      <dl><dt>At check-in</dt><dd>{reflection.before}</dd></dl>
      <span aria-hidden="true">→</span>
      <dl><dt>At check-out</dt><dd>{reflection.after}</dd></dl>
    </div>
    <p className="sx-muted">{reflection.description}</p>
  </section>;
}

// The rating statements are asked one at a time; a mood and all ten answers are required (N/A and
// "Prefer not to say" are answers). Feedback is optional. Responses never affect the score.
function CheckOutForm({ sector, identity, total, stored, checkIn }) {
  // A reflection skipped, or submitted with gaps, before answers were required opens as a form at its first gap.
  const firstGap = QUESTIONS.findIndex((_, index) => !stored?.answers?.[index]);
  const storedComplete = Boolean(stored && !stored.skipped && stored.mood && firstGap === -1);
  const [result, setResult] = useState(storedComplete ? 'submitted' : null);
  const [mood, setMood] = useState(stored?.mood || null);
  const [answers, setAnswers] = useState(stored?.answers || {});
  const [feedback, setFeedback] = useState(stored?.feedback || '');
  const [step, setStep] = useState(storedComplete || firstGap === -1 ? 0 : firstGap);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const focusTarget = useRef(null);
  const moved = useRef(false);
  const headingId = useId();
  const questionId = useId();
  const answered = Object.keys(answers).length;
  const steps = QUESTIONS.length + 1;
  const onFeedback = step === QUESTIONS.length;
  const missing = QUESTIONS.map((_, index) => index).filter(index => !answers[index]);
  const complete = Boolean(mood) && missing.length === 0;

  // Move focus to the new question (or result) only after the student acts, never on first render.
  useEffect(() => { if (moved.current) focusTarget.current?.focus({ preventScroll: true }); }, [step, result]);

  const go = next => { moved.current = true; setStep(next); };
  const answer = value => { setAnswers(current => ({ ...current, [step]: value })); go(step + 1); };
  const finish = async () => {
    if (!complete) return;
    setSaving(true); setError('');
    try {
      await saveSectorReflection(sector.id, { skipped: false, mood, answers, feedback });
    } catch (failure) {
      setError(failure.message || 'Your reflection could not be saved. Try again.');
      return;
    } finally { setSaving(false); }
    moved.current = true;
    setResult('submitted');
  };
  const reopen = () => { moved.current = true; setStep(0); setError(''); setResult(null); };

  return <section className="sx-panel sx-reflect" aria-labelledby={headingId}>
    <div className="sx-entry-head">
      <AnimatedBeacon identity={identity} className="sx-entry-beacon" state="listen" />
      <div><div className="sx-eyebrow">Beacon · Sector check-out</div>
        {result ? <>
          <h2 id={headingId} tabIndex={-1} ref={focusTarget}>Thank you for sharing your experience!</h2>
          <p className="sx-muted">Your experience matters. Your reflection is saved.</p>
        </> : <>
          <h2 id={headingId}>How are you feeling now that you’ve finished {sector.name}?</h2>
          <p className="sx-muted">You completed all {total} missions. Choose one feeling, then answer a few quick questions.
            There are no right or wrong answers, and your responses will not affect your score. About 90 seconds.</p>
        </>}
      </div>
    </div>

    {result ? <>
      <MoodReflection before={checkIn?.mood} after={mood} />
      <div className="sx-entry-actions">
      <button type="button" className="sx-btn" onClick={reopen}>Edit my reflection</button>
      </div>
    </> : <>
      <MoodPicker value={mood} onChange={value => { setMood(value); setError(''); }} labelledBy={headingId} compact />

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
            <button type="button" className="sx-btn primary" disabled={saving || !complete} aria-busy={saving} onClick={finish}>{saving ? 'Saving…' : 'Submit reflection'}</button>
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
            <button type="button" className="sx-btn" disabled={!answers[step]} onClick={() => go(step + 1)}>Next</button>
          </div>
        </div>}
      </div>

      {error && <p className="sx-summary-error" role="alert">{error}</p>}
      <div className="sx-reflect-footer">
        <small className="sx-muted" aria-live="polite">{answered} of {QUESTIONS.length} answered{!complete && <>
          {' · '}{[!mood && 'choose a feeling', missing.length === QUESTIONS.length ? `answer all ${QUESTIONS.length} statements`
            : missing.length === 1 ? `answer question ${missing[0] + 1}`
            : missing.length > 1 && `answer questions ${missing.slice(0, -1).map(index => index + 1).join(', ')} and ${missing.at(-1) + 1}`]
            .filter(Boolean).join(' and ')} to submit</>}</small>
      </div>
    </>}
  </section>;
}
