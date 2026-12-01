import { useEffect, useRef, useState } from 'react';
import { IdentityBeacon } from '../../prototype/components/CharacterBuilderGenerated';

// These exact strings are the server's allowlist (backend submissions.py CHECK_IN_REASONS / CHECK_IN_STRATEGIES).
const REASONS = ['I moved too quickly', 'I missed a detail in the question', 'I need to revisit the material',
  'A concept is still confusing', 'I was unsure how to use the data', 'I’m not sure yet'];
const REASON_VALUES = { 'I’m not sure yet': "I'm not sure yet" };
const STRATEGIES = ['Reread the question and identify key details', 'Review the concept or example', 'Look closely at the data', 'Ask Beacon for a hint'];
const SUPPORT = [
  ['I need to revisit the material', 'Return to Exploration', 'Revisit the sector Exploration resources.', 'exploration'],
  ['A concept is still confusing', 'Open practice exercise', 'A matching practice exercise will open here.', 'Practice exercises are not connected yet.'],
  ['I was unsure how to use the data', 'Watch a data video', 'A relevant video helps you work with the data.', 'A data video has not been connected yet.'],
];

function coaching(reasons) {
  if (reasons.includes('A concept is still confusing')) return 'That’s useful to notice. Let’s find a way to make the concept clearer.';
  if (reasons.includes('I moved too quickly')) return 'Noticing your pace is a useful first step. Let’s choose what to try next.';
  return 'Thanks for noticing that. Choose a strategy that feels useful to you.';
}

// Shown after a retry that is still incorrect. The question's score does not change; the reflection is saved.
export default function BeaconCheckIn({ identity, sectorName, questionNumber, total, onSave, onExploration, onClose }) {
  const [stage, setStage] = useState('reflect');
  const [reasons, setReasons] = useState([]);
  const [strategy, setStrategy] = useState('');
  const [note, setNote] = useState('');
  const [skipped, setSkipped] = useState(false);
  const [error, setError] = useState('');
  const [notices, setNotices] = useState({});
  const [saving, setSaving] = useState(false);
  const heading = useRef(null);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; };
  }, []);
  useEffect(() => { heading.current?.focus(); }, [stage]);

  const save = async body => {
    setSaving(true); setError('');
    try { await onSave(body); setSkipped(body.skipped); setStage('done'); }
    catch (failure) { setError(failure.message || 'Your check-in could not be saved. Try again.'); }
    finally { setSaving(false); }
  };
  const next = () => {
    if (!reasons.length) { setError('Choose at least one option, or skip this check-in.'); return; }
    setError(''); setStage('strategy');
  };
  const submit = () => {
    if (!strategy) { setError('Choose a strategy, or skip this check-in.'); return; }
    save({ skipped: false, reasons: reasons.map(reason => REASON_VALUES[reason] || reason), strategy, note });
  };
  const skip = () => save({ skipped: true });
  const restart = () => { setReasons([]); setStrategy(''); setNote(''); setError(''); setNotices({}); setStage('reflect'); };
  const skipButton = <button type="button" className="ci-btn secondary" disabled={saving} onClick={skip}>Skip check-in</button>;
  const beacon = text => <div className="ci-beacon"><IdentityBeacon identity={identity} className="ci-avatar" /><div><strong>Beacon</strong><p>{text}</p></div></div>;

  return <div className="ci-overlay" role="dialog" aria-modal="true" aria-label="Beacon check-in">
    <div className="ci-screen">
      <header><strong>✦ SCALARIS &nbsp; / &nbsp; {sectorName.toUpperCase()}</strong><span>Mission review · Question {questionNumber} of {total}</span></header>
      <div className="ci-main">
        <div className="ci-tag">BEACON CHECK-IN</div>
        {stage === 'reflect' && <section>
          <h1 tabIndex={-1} ref={heading}>Let’s figure this out together.</h1>
          <p>Your second choice wasn’t quite right. Taking a moment to reflect can help you find a new way forward.</p>
          {beacon('What do you think got in the way? There’s no wrong answer.')}
          <fieldset><legend>Choose all that apply</legend>{REASONS.map(reason => <label className="ci-option" key={reason}>
            <input type="checkbox" checked={reasons.includes(reason)} onChange={() => setReasons(current => current.includes(reason) ? current.filter(item => item !== reason) : [...current, reason])} />{reason}</label>)}</fieldset>
          <p className="ci-small">You can skip this check-in and continue.</p>
          {error && <p className="ci-error" role="alert">{error}</p>}
          <div className="ci-actions"><button type="button" className="ci-btn" onClick={next}>Choose a next step</button>{skipButton}</div>
        </section>}
        {stage === 'strategy' && <section>
          <h1 tabIndex={-1} ref={heading}>Choose a strategy to try.</h1>
          {beacon(coaching(reasons))}
          {SUPPORT.some(([reason]) => reasons.includes(reason)) && <div aria-live="polite"><strong>Support for your selections</strong>
            {SUPPORT.filter(([reason]) => reasons.includes(reason)).map(([reason, label, description, action]) => <div className="ci-recap" key={reason}>
              <strong>{reason}</strong><p>{description}</p>
              <button type="button" className="ci-btn secondary" onClick={() => action === 'exploration' ? onExploration() : setNotices(current => ({ ...current, [reason]: action }))}>{label}</button>
              {notices[reason] && <p className="ci-small" role="status">{notices[reason]}</p>}
            </div>)}</div>}
          <fieldset><legend>What would help you move forward?</legend>{STRATEGIES.map(item => <label className="ci-option" key={item}>
            <input type="radio" name="ci-strategy" checked={strategy === item} onChange={() => setStrategy(item)} />{item}</label>)}</fieldset>
          <label htmlFor="ci-note"><strong>Anything else you noticed?</strong> <span className="ci-small">Optional</span></label>
          <textarea id="ci-note" maxLength={1000} value={note} onChange={event => setNote(event.target.value)} placeholder="Write a thought for yourself…" />
          {error && <p className="ci-error" role="alert">{error}</p>}
          <div className="ci-actions"><button type="button" className="ci-btn" disabled={saving} onClick={submit}>{saving ? 'Saving…' : 'Save and continue'}</button>
            <button type="button" className="ci-btn secondary" onClick={() => { setError(''); setStage('reflect'); }}>Back</button>{skipButton}</div>
        </section>}
        {stage === 'done' && <section>
          <h1 tabIndex={-1} ref={heading}>{skipped ? 'Ready to continue.' : 'Your next step is ready.'}</h1>
          {beacon(skipped ? 'You can keep learning at your own pace.' : 'Reflection is part of learning. Keep this strategy in mind as you continue.')}
          {!skipped && <div className="ci-recap">My strategy: {strategy}</div>}
          <p className="ci-small">Your score stays the same for this question. Continue to the next question needing review.</p>
          <div className="ci-actions"><button type="button" className="ci-btn" onClick={restart}>Try the check-in again</button>
            <button type="button" className="ci-btn" onClick={onClose}>Return to mission summary</button></div>
        </section>}
      </div>
    </div>
  </div>;
}
