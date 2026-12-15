import { useEffect, useRef, useState } from 'react';
import { api, requestKey, segment } from '../../api/client';
import AnimatedBeacon from '../beacon/AnimatedBeacon';
import { firstAttemptBeaconState } from '../beacon/beaconState';
import { useBeaconChallenge } from '../beacon/ChallengeContext';
import ContentBlocks from './ContentBlocks';
import BeaconCheckIn from './BeaconCheckIn';
import MissionBeacon from './MissionBeacon';
import Question from './Question';
import './mission-summary.css';

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const count = n => WORDS[n] || String(n);
const optionText = option => option ? `${option.label ? `${option.label}. ` : ''}${option.text}` : 'No answer';
const savedAnswerText = (question, value) => {
  if (value == null || value === '' || (Array.isArray(value) && !value.length)) return 'No answer';
  const values = Array.isArray(value) ? value : [value];
  return values.map(answer => {
    const option = question.options?.find(entry => entry.id === answer);
    return option ? optionText(option) : String(answer);
  }).join('; ');
};

// After attempt 1 the server reports right/wrong per question (never the right option). Each incorrect
// question can be retried once; the retry is locked on submit and the final score includes retries.
export default function MissionSummary({ run, definition, answers, identity, title, sectorName, missionNumber, onRunChange, onBack, onExploration, onNextMission }) {
  const { refresh: refreshXp } = useBeaconChallenge();
  useEffect(() => { refreshXp().catch(() => {}); }, [run.rev, refreshXp]);
  const result = run.result;
  const hasQuestionResults = Array.isArray(result.questionResults) && result.questionResults.length > 0;
  // Historical submissions are final: do not offer retry/finalize operations they never supported.
  const review = (hasQuestionResults && result.review) || { status: 'FINAL', checkIns: {} };
  const final = review.status === 'FINAL';
  const questions = definition.questions || [];
  const byId = Object.fromEntries(questions.map(question => [question.id, question]));
  const resultsById = Object.fromEntries((result.questionResults || []).map(item => [item.questionId, item]));
  const items = questions.map(question => resultsById[question.id] || { questionId: question.id });
  const total = items.length;
  const completeResults = total > 0 && items.every(item => typeof item.correct === 'boolean');
  // The historical exact-match grader awarded one point per question. Never infer which were correct.
  const correctNow = completeResults ? items.filter(item => item.correct || item.retry?.correct).length
    : result.gradingMode === 'exact_option_match' && result.maximumScore === total ? result.score : null;
  const percent = Math.round(result.percentage ?? (result.maximumScore > 0 ? result.score / result.maximumScore * 100 : completeResults ? correctNow / total * 100 : 0));
  const [open, setOpen] = useState({});
  const [retaking, setRetaking] = useState(null);
  const [choice, setChoice] = useState(null);
  const [retakeError, setRetakeError] = useState('');
  const [flash, setFlash] = useState(null);
  const rows = useRef({});
  const [busy, setBusy] = useState(null);
  const [pageError, setPageError] = useState('');
  const [checkIn, setCheckIn] = useState(null);
  const pendingCheckIn = !final ? items.find(item => item.retry && !item.retry.correct && !review.checkIns?.[item.questionId]) : null;

  // A wrong retry always leads into the Beacon check-in, including after a reload.
  useEffect(() => {
    if (!checkIn && pendingCheckIn) setCheckIn({ questionId: pendingCheckIn.questionId });
  }, [checkIn, pendingCheckIn]);

  const send = async (path, body, label) => {
    setBusy(label); setPageError('');
    try {
      const response = await api(`/v1/mission-runs/${segment(run.runId)}/${path}`, { method: 'POST', key: requestKey(), body: { expectedVersion: run.rev, ...body } });
      onRunChange(response.run);
      return response;
    } catch (failure) {
      if (failure.status === 409 && failure.code === 'VERSION_CONFLICT') {
        const latest = await api(`/v1/runs/${segment(run.runId)}`).catch(() => null);
        if (latest) onRunChange(latest.run);
      }
      throw failure;
    } finally { setBusy(null); }
  };

  // Back on the summary after a retake, bring the student to the question they just answered.
  useEffect(() => {
    if (!retaking && flash) rows.current[flash.questionId]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [retaking, flash]);

  const startRetake = questionId => {
    setChoice(null); setRetakeError(''); setFlash(null); setRetaking(questionId);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const submitRetake = async () => {
    if (!choice) { setRetakeError('Choose an answer before submitting.'); return; }
    setRetakeError('');
    try {
      const response = await send('retries', { questionId: retaking, answer: choice }, 'retake');
      setFlash({ questionId: retaking, correct: response.retryCorrect });
      setRetaking(null);
      if (!response.retryCorrect) setCheckIn({ questionId: retaking });
    } catch (failure) { setRetakeError(failure.message); }
  };

  const saveCheckIn = async (questionId, body) => { await send('check-ins', { questionId, ...body }, 'check-in'); };

  const finish = async () => {
    try {
      await send('finalize', {}, 'finalize');
      setOpen({});
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (failure) { setPageError(failure.message); }
  };

  const retried = items.filter(item => item.retry).length;
  const improved = correctNow - (result.firstAttempt?.score ?? correctNow);
  const recap = !hasQuestionResults
    ? `You finished with ${result.score} out of ${result.maximumScore} points (${percent}%). Your saved answers are available in the question recap below.`
    : `You finished with ${correctNow} out of ${total} correct (${percent}%). `
    + (retried ? `You retried ${retried} ${retried === 1 ? 'question' : 'questions'}${improved > 0 ? ` and improved by ${improved} ${improved === 1 ? 'answer' : 'answers'}` : ''}. ` : 'You chose to finish with your first-attempt answers. ')
    + (correctNow === total ? 'Great work using the data to make your decisions!' : `Keep practicing and use evidence before making a claim. You can revisit ${sectorName} Exploration for more support.`);
  const firstAttemptState = firstAttemptBeaconState(result);
  const feedbackState = final ? 'celebrate' : flash ? 'listen' : firstAttemptState;
  const firstAttemptMessage = firstAttemptState === 'celebrate'
    ? 'Well done on your first attempt! Review your answers and try any questions you missed.'
    : firstAttemptState === 'encourage'
      ? 'You can do it! Review the questions you missed, use a hint if you need one, and try another approach.'
      : 'Your saved result is ready to review below.';

  if (retaking && byId[retaking]) {
    const question = byId[retaking];
    const number = items.findIndex(item => item.questionId === retaking) + 1;
    return <main className="page remote-run remote-mission">
      <div className="remote-run-toolbar"><button type="button" className="btn secondary" onClick={() => setRetaking(null)}>← Back to mission summary</button></div>
      <header className="section-title remote-run-heading"><div><p className="remote-run-context">{sectorName} · Retake</p>
        <h1>{title}</h1><p>Retake · Question {number} of {total}</p></div></header>
      <section className="callout ms-retake-note"><p>You have one retake for this question. Your answer is locked when you submit, and your score updates if it is correct.</p></section>
      <div className="remote-run-layout"><div className="remote-run-work">
        <section className="card remote-question-card">
          {(question.stimulusIds || []).map(id => <ContentBlocks key={id} runId={run.runId} blocks={definition.stimuli?.find(stimulus => stimulus.id === id)?.content} />)}
          <Question question={question} value={choice} onChange={setChoice} runId={run.runId} disabled={busy === 'retake'} />
        </section>
        {retakeError && <p className="ms-retake-error" role="alert">{retakeError}</p>}
        <footer className="remote-run-toolbar"><button type="button" className="btn secondary" onClick={() => setRetaking(null)}>Cancel</button>
          <button type="button" className="btn" disabled={busy === 'retake'} onClick={submitRetake}>{busy === 'retake' ? 'Submitting…' : 'Submit retake'}</button></footer>
      </div><MissionBeacon key={question.id} identity={identity} question={question} state="encourage" /></div>
    </main>;
  }

  return <main className="page ms-page"><div className="ms-wrap">
    <div className="ms-eyebrow">{sectorName} sector{missionNumber ? <> &nbsp; / &nbsp; Mission {missionNumber}</> : null}</div>
    <h1>{title}</h1>
    <p className="ms-sub">Mission summary · Activity {total} of {total}</p>

    <section className="ms-panel" aria-labelledby="ms-heading">
      <div className="ms-heading"><div><h2 id="ms-heading">{final ? 'Final mission summary' : 'Mission completed'}</h2>
        <p className="ms-caption">{!hasQuestionResults ? 'Your saved mission score.' : final ? 'Your score after review and any retries.' : 'Here is how you did on your first attempt.'}</p></div>
        <span className="ms-pill">{final ? 'FINAL SCORE' : 'FIRST REVIEW'}</span></div>
      <div className="ms-stats">
        <div className="ms-stat good"><strong>{correctNow ?? '—'}</strong><span>Correct</span></div>
        <div className="ms-stat wrong"><strong>{correctNow == null ? '—' : total - correctNow}</strong><span>Incorrect</span></div>
        <div className="ms-stat score"><strong>{percent}%</strong><span>Overall score</span></div>
      </div>
      <div className="ms-bar" role="progressbar" aria-label="Mission score" aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent}><div className="ms-fill" style={{ width: `${percent}%` }} /></div>
      <div className="ms-split"><span>{correctNow == null ? `${result.score} of ${result.maximumScore} points` : `${correctNow} of ${total} questions correct`}</span><span>{final ? 'Final score' : 'First attempt'}</span></div>
      {run.xp?.eligible && <p className="ms-xp"><strong>{run.xp.targetXp} XP</strong> for this result · {run.xp.bestXp} XP personal best at this difficulty. First correct answers earn {run.xp.baseXp} XP; correct retries earn {run.xp.baseXp / 2}. Only improvements add to your total.</p>}
      {result.feedback && <p>{result.feedback}</p>}
    </section>

    <section className="ms-panel ms-beacon" aria-labelledby="ms-beacon-title">
      <AnimatedBeacon identity={identity} className="ms-feedback-beacon" state={feedbackState}
        celebrationKey={`${run.runId}:${final ? 'complete' : 'first-attempt'}`} restingState={final ? 'idle' : 'listen'} />
      <div><h3 id="ms-beacon-title">{final ? 'Mission complete!' : 'Beacon · Your first-attempt recap'}</h3>
        <p>{final ? recap : firstAttemptMessage}</p></div>
    </section>

    <section className="ms-panel" aria-labelledby="ms-recap-title">
      <div className="ms-heading"><div><h2 id="ms-recap-title">Your question recap</h2>
        <p className="ms-caption">{final ? 'Review your final result for each question.' : `Review all ${count(total)} questions. Use Retake to answer any incorrect question once more before viewing your final score.`}</p></div></div>
      {!completeResults && <p className="ms-note">Per-question results were not saved for this submission. Your overall score and submitted answers are preserved.</p>}
      {items.map((item, index) => {
        const question = byId[item.questionId];
        const ok = item.correct || item.retry?.correct;
        const known = typeof item.correct === 'boolean';
        const canRetry = !final && item.correct === false && !item.retry;
        const detailId = `ms-detail-${index}`;
        return <article className="ms-question" key={item.questionId} ref={node => { rows.current[item.questionId] = node; }}>
          <div className="ms-qrow">
            <span className="ms-number" aria-hidden="true">{index + 1}</span>
            <div className="ms-qtext"><h3>{question.skillLabel || `Question ${index + 1}`}</h3><small>Question {index + 1}</small></div>
            <span className={`ms-result ${known ? ok ? 'yes' : 'no' : 'unknown'}`}>{!known ? 'Result unavailable' : ok ? '✓ Correct' : '✕ Incorrect'}</span>
            {canRetry && <button type="button" className="ms-btn primary" disabled={Boolean(busy)} onClick={() => startRetake(item.questionId)}>Retake</button>}
            <button type="button" className="ms-btn secondary" aria-expanded={Boolean(open[item.questionId])} aria-controls={detailId}
              onClick={() => setOpen(current => ({ ...current, [item.questionId]: !current[item.questionId] }))}>{open[item.questionId] ? 'Hide details' : 'View details'}</button>
          </div>
          {flash?.questionId === item.questionId && <div className="ms-retry-feedback" role="status">
            {typeof flash.correct === 'boolean' && <AnimatedBeacon identity={identity} className="ms-retry-beacon"
              state={flash.correct ? 'celebrate' : 'encourage'} celebrationKey={`${run.runId}:retry:${item.questionId}`} />}
            <div>
            {typeof flash.correct === 'boolean' && <p className={`ms-flash ${flash.correct ? 'yes' : 'no'}`}>{flash.correct
              ? '✓ Your retake was correct. Your score has been updated.'
              : 'Your retake was not correct, so your score stays the same for this question.'}</p>}
            {flash.note && <p className="ms-flash note">Beacon: {flash.note}</p>}
            </div>
          </div>}
          {open[item.questionId] && <div className="ms-detail" id={detailId}>
            {(question.stimulusIds || []).map(id => <ContentBlocks key={id} runId={run.runId} blocks={definition.stimuli?.find(stimulus => stimulus.id === id)?.content} />)}
            <p>{question.prompt}</p>
            <ContentBlocks blocks={question.content} runId={run.runId} />
            <div className="ms-original">Original answer: {savedAnswerText(question, answers[item.questionId])}</div>
            {item.retry && <><div className="ms-answer">Submitted retry: {savedAnswerText(question, item.retry.answer)}</div>
              <div className="ms-locked">🔒 Retry submitted and locked. This answer cannot be changed.</div></>}
            {canRetry && <p className="ms-note">Use Retake to answer this question once more.</p>}
            {item.retry && !final && <div className="ms-feedback">Retake submitted. You have used your retake for this question.</div>}
          </div>}
        </article>;
      })}
      {pageError && <p className="ms-error" role="alert">{pageError}</p>}
      <div className="ms-actions">{final ? <>
        {onNextMission && <button type="button" className="ms-btn primary" onClick={onNextMission}>Go to next mission</button>}
        <button type="button" className="ms-btn" onClick={onBack}>Return to {sectorName}</button>
      </> : <button type="button" className="ms-btn primary" disabled={Boolean(busy)} onClick={finish}>{busy === 'finalize' ? 'Finishing…' : 'Finish review & see final score'}</button>}</div>
      <p className="ms-note">{final ? 'Your final score is saved.' : 'You may finish without retaking every incorrect question. Your final score includes any submitted retakes.'}</p>
    </section>

    {checkIn && <BeaconCheckIn key={checkIn.questionId} identity={identity} sectorName={sectorName} question={byId[checkIn.questionId]}
      questionNumber={items.findIndex(item => item.questionId === checkIn.questionId) + 1} total={total}
      onSave={body => saveCheckIn(checkIn.questionId, body)} onExploration={skill => (onExploration || onBack)(skill)}
      onClose={note => {
        const questionId = checkIn.questionId;
        setCheckIn(null);
        if (note) setFlash(current => ({ ...(current?.questionId === questionId ? current : {}), questionId, note }));
      }} />}
  </div></main>;
}
