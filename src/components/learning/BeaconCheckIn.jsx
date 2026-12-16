import { useEffect, useRef, useState } from 'react';
import AnimatedBeacon from '../beacon/AnimatedBeacon';

// One reason per check-in. Each choice leads to its own next step.
// The server only accepts its fixed reason and strategy lists (backend submissions.py CHECK_IN_REASONS /
// CHECK_IN_STRATEGIES), so every choice is saved as an allowed reason plus the strategy its next step represents.
const CHOICES = [
  { label: 'I moved too quickly', next: 'done', reason: 'I moved too quickly', strategy: 'Reread the question and identify key details' },
  { label: 'I missed a detail in the question', next: 'done', reason: 'I missed a detail in the question', strategy: 'Reread the question and identify key details' },
  { label: 'I need to revisit the material', next: 'revisit', reason: 'I need to revisit the material', strategy: 'Review the concept or example' },
  { label: 'A concept is still confusing', next: 'practice', reason: 'A concept is still confusing', strategy: 'Review the concept or example' },
  { label: 'How do I start this problem or solve this?', next: 'steps', reason: 'I was unsure how to use the data', strategy: 'Ask Beacon for a hint' },
];

// Used when a question has no authored step-by-step help.
const GENERAL_STEPS = [
  'Identify what you are finding. Reread the question and name the quantity it asks for.',
  'Find the numbers that matter. Note which values are the part, the whole, or the groups being compared.',
  'Choose the operation. Decide whether you need to divide, compare, find a rate, or read a trend.',
  'Calculate carefully, and keep track of the units.',
  'Interpret the result. Check that your answer makes sense in the context of the data.',
];

const text = value => typeof value === 'string' ? value.trim() : '';

// Optional authored practice: question.support.practice = { prompt, options: [{ id, text }], answer, explanation }.
function practiceFor(question) {
  const practice = question?.support?.practice;
  const options = Array.isArray(practice?.options) ? practice.options.filter(option => option && text(option.id) && text(option.text)) : [];
  if (!text(practice?.prompt) || options.length < 2 || !options.some(option => option.id === practice.answer)) return null;
  return { prompt: text(practice.prompt), options, answer: practice.answer, explanation: text(practice.explanation) };
}

// Shown after a retry that is still incorrect. The question's score does not change; the check-in is saved.
export default function BeaconCheckIn({ identity, sectorName, question, questionNumber, total, onSave, onExploration, onClose }) {
  const [stage, setStage] = useState('reflect');
  const [choice, setChoice] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [practiceAnswer, setPracticeAnswer] = useState(null);
  const [practiceResult, setPracticeResult] = useState('');
  const [practiceCorrect, setPracticeCorrect] = useState(null);
  const [practiceCheck, setPracticeCheck] = useState(0);
  const heading = useRef(null);
  const skill = text(question?.skillLabel);
  const hint = text(question?.support?.hint);
  const stuckIntro = text(question?.support?.stuck?.introduction);
  const stuckSteps = Array.isArray(question?.support?.stuck?.steps) ? question.support.stuck.steps.map(text).filter(Boolean) : [];
  const practice = practiceFor(question);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; };
  }, []);
  useEffect(() => { heading.current?.focus(); }, [stage]);

  const save = async body => {
    setSaving(true); setError('');
    try { await onSave(body); return true; }
    catch (failure) { setError(failure.message || 'Your check-in could not be saved. Try again.'); return false; }
    finally { setSaving(false); }
  };
  const next = async () => {
    const selected = CHOICES[choice];
    if (!selected) { setError('Choose one option, or skip this check-in.'); return; }
    if (!await save({ skipped: false, reasons: [selected.reason], strategy: selected.strategy, note: '' })) return;
    if (selected.next === 'done') onClose('Thanks for reflecting. Use that insight as you continue.');
    else setStage(selected.next);
  };
  const skip = async () => { if (await save({ skipped: true })) onClose('Check-in skipped. You can continue your review.'); };
  const restart = () => { setChoice(null); setPracticeAnswer(null); setPracticeResult(''); setPracticeCorrect(null); setError(''); setStage('reflect'); };
  const checkPractice = () => {
    if (!practiceAnswer) { setPracticeResult('Choose an answer when you’re ready.'); return; }
    setPracticeCorrect(practiceAnswer === practice.answer);
    setPracticeCheck(current => current + 1);
    setPracticeResult(practiceAnswer === practice.answer
      ? `That’s right!${practice.explanation ? ` ${practice.explanation}` : ''}`
      : 'Not quite. Look at the concept again and try another answer.');
  };

  const returnButton = <button type="button" className="ci-btn secondary" onClick={() => onClose()}>Return to mission summary</button>;
  const backButton = <button type="button" className="ci-btn secondary" onClick={restart}>Back to check-in</button>;
  const skillName = skill || 'this skill';

  return <div className="ci-overlay" role="dialog" aria-modal="true" aria-label="Beacon check-in">
    <div className="ci-screen">
      <header><strong>✦ SCALARIS &nbsp; / &nbsp; {sectorName.toUpperCase()}</strong><span>Mission review · Question {questionNumber} of {total}</span></header>
      <div className="ci-main">
        {stage === 'reflect' && <section>
          <div className="ci-tag">BEACON CHECK-IN</div>
          <h1 tabIndex={-1} ref={heading}>Let’s figure this out together.</h1>
          <p>Your second choice wasn’t quite right. Taking a moment to reflect can help you find a new way forward.</p>
          <div className="ci-beacon"><AnimatedBeacon identity={identity} className="ci-avatar" state="encourage" />
            <div><strong>Beacon</strong><p>What do you think got in the way? There’s no wrong answer.</p></div></div>
          <fieldset><legend>Choose one</legend>{CHOICES.map((item, index) => <label className="ci-option" key={item.label}>
            <input type="radio" name="ci-reason" checked={choice === index} onChange={() => { setChoice(index); setError(''); }} />{item.label}</label>)}</fieldset>
          {error && <p className="ci-error" role="alert">{error}</p>}
          <div className="ci-actions">
            <button type="button" className="ci-btn" disabled={choice === null || saving} aria-busy={saving} onClick={next}>{saving ? 'Saving…' : 'Continue'}</button>
            <button type="button" className="ci-btn secondary" disabled={saving} onClick={skip}>Skip check-in</button>
          </div>
        </section>}

        {stage === 'revisit' && <section>
          <div className="ci-tag">BEACON · REVISIT THE MATERIAL</div>
          <h1 tabIndex={-1} ref={heading}>Let’s revisit the material.</h1>
          <p>Take time to review the material before you return to your mission. Your review is saved, so nothing is lost.</p>
          <div className="ci-panel">
            <span className="ci-pill">{sectorName.toUpperCase()} EXPLORATION</span>
            <h2>{skill ? `Review: ${skill}` : 'Review this question’s skill'}</h2>
            {hint ? <p><strong>Beacon’s tip:</strong> {hint}</p> : <p>Look at how this skill is used in the sector’s examples before trying a similar question again.</p>}
            <p className="ci-small">Your review stays open while you explore. Choose Return to mission review in {sectorName} Exploration to come back and retake your other questions.</p>
          </div>
          <div className="ci-actions">
            <button type="button" className="ci-btn" onClick={() => onExploration(skill)}>Open {skillName} in Exploration</button>
            {returnButton}{backButton}
          </div>
        </section>}

        {stage === 'practice' && <section>
          <div className="ci-tag">BEACON WORKSHOP · OPTIONAL</div>
          <h1 tabIndex={-1} ref={heading}>Let’s practice together.</h1>
          <p>Try a similar question to explore the idea. This practice does not change your mission score.</p>
          <div className="ci-beacon"><AnimatedBeacon identity={identity} className="ci-avatar"
            state={practiceCorrect === true ? 'celebrate' : 'encourage'} celebrationKey={`practice:${practiceCheck}`} restingState="encourage" />
            <div><strong>Beacon</strong><p>{practiceCorrect === true ? 'Well done! You used this skill to solve the practice question.'
              : 'You can do it! Use what you learned and try the practice question.'}</p></div></div>
          <div className="ci-panel">
            <h2>Practice: {skillName}</h2>
            {practice ? <>
              <p>{practice.prompt}</p>
              <fieldset><legend>Choose an answer</legend>{practice.options.map(option => <label className="ci-option" key={option.id}>
                <input type="radio" name="ci-practice" checked={practiceAnswer === option.id} onChange={() => { setPracticeAnswer(option.id); setPracticeResult(''); setPracticeCorrect(null); }} />{option.text}</label>)}</fieldset>
              {practiceResult && <div className="ci-feedback" role="status">{practiceResult}</div>}
            </> : <>
              <p className="ci-small" role="status">Practice questions for {skillName} are not connected yet. When they are, you’ll answer one here and check your answer.</p>
              {hint && <p><strong>Beacon’s tip:</strong> {hint}</p>}
            </>}
          </div>
          <div className="ci-actions">
            <button type="button" className="ci-btn" disabled={!practice} onClick={checkPractice}>Check my answer</button>
            {returnButton}{backButton}
          </div>
        </section>}

        {stage === 'steps' && <section>
          <div className="ci-tag">BEACON’S STEP-BY-STEP</div>
          <h1 tabIndex={-1} ref={heading}>Let’s work through it step by step.</h1>
          <p>{stuckIntro || 'Here is a way to start a problem like this one.'}</p>
          <div className="ci-panel">
            <ol className="ci-steps">{(stuckSteps.length ? stuckSteps : GENERAL_STEPS).map((step, index) => <li key={index}>{step}</li>)}</ol>
            <p className="ci-small">Use the same approach the next time you see a question like this.</p>
          </div>
          <div className="ci-actions">{returnButton}{backButton}</div>
        </section>}
      </div>
    </div>
  </div>;
}
