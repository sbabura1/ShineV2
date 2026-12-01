import { useEffect, useState } from 'react';
import { api, requestKey, segment } from '../../api/client';
import { IdentityBeacon } from '../../prototype/components/CharacterBuilderGenerated';
import ContentBlocks from './ContentBlocks';
import BeaconCheckIn from './BeaconCheckIn';
import './mission-summary.css';

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const count = n => WORDS[n] || String(n);
const optionText = option => option ? `${option.label ? `${option.label}. ` : ''}${option.text}` : 'No answer';

// After attempt 1 the server reports right/wrong per question (never the right option). Each incorrect
// question can be retried once; the retry is locked on submit and the final score includes retries.
export default function MissionSummary({ run, definition, answers, identity, title, sectorName, missionNumber, onRunChange, onBack, onNextMission }) {
  const result = run.result;
  const review = result.review || { status: 'FINAL', checkIns: {} };
  const final = review.status === 'FINAL';
  const questions = definition.questions || [];
  const byId = Object.fromEntries(questions.map(question => [question.id, question]));
  const items = result.questionResults.filter(item => byId[item.questionId]);
  const total = items.length;
  const correctNow = items.filter(item => item.correct || item.retry?.correct).length;
  const percent = Math.round(result.percentage ?? (total ? correctNow / total * 100 : 0));
  const [open, setOpen] = useState({});
  const [choices, setChoices] = useState({});
  const [errors, setErrors] = useState({});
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

  const submitRetry = async questionId => {
    const answer = choices[questionId];
    if (!answer) { setErrors(current => ({ ...current, [questionId]: 'Choose an answer before submitting.' })); return; }
    setErrors(current => ({ ...current, [questionId]: '' }));
    try {
      const response = await send('retries', { questionId, answer }, `retry:${questionId}`);
      if (!response.retryCorrect) setCheckIn({ questionId });
    } catch (failure) { setErrors(current => ({ ...current, [questionId]: failure.message })); }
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
  const recap = `You finished with ${correctNow} out of ${total} correct (${percent}%). `
    + (retried ? `You retried ${retried} ${retried === 1 ? 'question' : 'questions'}${improved > 0 ? ` and improved by ${improved} ${improved === 1 ? 'answer' : 'answers'}` : ''}. ` : 'You chose to finish with your first-attempt answers. ')
    + (correctNow === total ? 'Great work using the data to make your decisions!' : `Keep practicing and use evidence before making a claim. You can revisit ${sectorName} Exploration for more support.`);

  return <main className="page ms-page"><div className="ms-wrap">
    <div className="ms-eyebrow">{sectorName} sector{missionNumber ? <> &nbsp; / &nbsp; Mission {missionNumber}</> : null}</div>
    <h1>{title}</h1>
    <p className="ms-sub">Mission summary · Activity {total} of {total}</p>

    <section className="ms-panel" aria-labelledby="ms-heading">
      <div className="ms-heading"><div><h2 id="ms-heading">{final ? 'Final mission summary' : 'Mission completed'}</h2>
        <p className="ms-caption">{final ? 'Your score after review and any retries.' : 'Here is how you did on your first attempt.'}</p></div>
        <span className="ms-pill">{final ? 'FINAL SCORE' : 'FIRST REVIEW'}</span></div>
      <div className="ms-stats">
        <div className="ms-stat good"><strong>{correctNow}</strong><span>Correct</span></div>
        <div className="ms-stat wrong"><strong>{total - correctNow}</strong><span>Incorrect</span></div>
        <div className="ms-stat score"><strong>{percent}%</strong><span>Overall score</span></div>
      </div>
      <div className="ms-bar" role="progressbar" aria-label="Mission score" aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent}><div className="ms-fill" style={{ width: `${percent}%` }} /></div>
      <div className="ms-split"><span>{correctNow} of {total} questions correct</span><span>{final ? 'Final score' : 'First attempt'}</span></div>
    </section>

    {final && <section className="ms-panel ms-beacon" aria-labelledby="ms-beacon-title">
      <IdentityBeacon identity={identity} className="ms-avatar" />
      <div><div className="ms-eyebrow">Beacon · Your learning companion</div><h3 id="ms-beacon-title">Your mission recap</h3><p>{recap}</p></div>
    </section>}

    <section className="ms-panel" aria-labelledby="ms-recap-title">
      <div className="ms-heading"><div><h2 id="ms-recap-title">Your question recap</h2>
        <p className="ms-caption">{final ? 'Review your final result for each question.' : `Review all ${count(total)} questions. You can retry any incorrect answers once before viewing your final score.`}</p></div></div>
      {items.map((item, index) => {
        const question = byId[item.questionId];
        const ok = item.correct || item.retry?.correct;
        const option = id => question.options?.find(entry => entry.id === id);
        const canRetry = !final && !item.correct && !item.retry;
        const detailId = `ms-detail-${index}`;
        return <article className="ms-question" key={item.questionId}>
          <div className="ms-qrow">
            <span className="ms-number" aria-hidden="true">{index + 1}</span>
            <div className="ms-qtext"><h3>{question.skillLabel || `Question ${index + 1}`}</h3><small>Question {index + 1}</small></div>
            <span className={`ms-result ${ok ? 'yes' : 'no'}`}>{ok ? '✓ Correct' : '✕ Incorrect'}</span>
            <button type="button" className="ms-btn secondary" aria-expanded={Boolean(open[item.questionId])} aria-controls={detailId}
              onClick={() => setOpen(current => ({ ...current, [item.questionId]: !current[item.questionId] }))}>{open[item.questionId] ? 'Hide details' : 'View details'}</button>
          </div>
          {open[item.questionId] && <div className="ms-detail" id={detailId}>
            <p>{question.prompt}</p>
            <ContentBlocks blocks={question.content} runId={run.runId} />
            <div className="ms-original">Original answer: {optionText(option(answers[item.questionId]))}</div>
            {item.retry && <><div className="ms-answer">Submitted retry: {optionText(option(item.retry.answer))}</div>
              <div className="ms-locked">🔒 Retry submitted and locked. This answer cannot be changed.</div></>}
            {canRetry && <>
              <div className="ms-beacon-help"><IdentityBeacon identity={identity} className="ms-avatar" />
                <div><div className="ms-eyebrow">Beacon explains</div><p>{question.support?.hint || 'Look carefully at the information in the question and compare it with your answer.'}</p></div></div>
              <p className="ms-note">Choose one answer. Once submitted, your retry is locked.</p>
              <div className="ms-options" role="radiogroup" aria-label="Choose a new answer">{question.options.map(entry => <label key={entry.id}>
                <input type="radio" name={`retry-${item.questionId}`} value={entry.id} checked={choices[item.questionId] === entry.id}
                  onChange={() => setChoices(current => ({ ...current, [item.questionId]: entry.id }))} /> {optionText(entry)}</label>)}</div>
              <button type="button" className="ms-btn primary" disabled={Boolean(busy)} onClick={() => submitRetry(item.questionId)}>{busy === `retry:${item.questionId}` ? 'Submitting…' : 'Submit retry'}</button>
              <div className="ms-feedback" role="status">{errors[item.questionId]}</div>
            </>}
            {item.retry && !final && <div className="ms-feedback">Retry submitted. You have used your retry for this question.</div>}
          </div>}
        </article>;
      })}
      {pageError && <p className="ms-error" role="alert">{pageError}</p>}
      <div className="ms-actions">{final ? <>
        {onNextMission && <button type="button" className="ms-btn primary" onClick={onNextMission}>Go to next mission</button>}
        <button type="button" className="ms-btn" onClick={onBack}>Return to {sectorName}</button>
      </> : <button type="button" className="ms-btn primary" disabled={Boolean(busy)} onClick={finish}>{busy === 'finalize' ? 'Finishing…' : 'Finish review & see final score'}</button>}</div>
      <p className="ms-note">{final ? 'Your final score is saved.' : 'You may finish without retrying every incorrect question. Your final score includes any submitted retries.'}</p>
    </section>

    {checkIn && <BeaconCheckIn key={checkIn.questionId} identity={identity} sectorName={sectorName}
      questionNumber={items.findIndex(item => item.questionId === checkIn.questionId) + 1} total={total}
      onSave={body => saveCheckIn(checkIn.questionId, body)} onExploration={onBack} onClose={() => setCheckIn(null)} />}
  </div></main>;
}
