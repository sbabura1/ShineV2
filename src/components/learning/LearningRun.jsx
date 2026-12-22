import { useEffect, useRef, useState } from 'react';
import useRun from '../../api/useRun';
import Question from './Question';
import ContentBlocks from './ContentBlocks';
import MissionBeacon from './MissionBeacon';
import MissionSummary from './MissionSummary';
import { questionProgress } from './progress';
import DelayedBeaconLoading from '../loading/BeaconLoading';

function Evidence({ question, value = {}, onChange, disabled }) {
  const set = (key, next) => onChange({ ...value, [key]: next });
  const textFields = [['initialWork', 'Initial analysis'], ['freshDataTest', 'Fresh-data test'], ['testResult', 'Test result'],
    ['revisionOrRetainedChoice', 'Revision or reason for keeping your choice'], ['limit', 'Limitation']];
  return <fieldset className="remote-evidence" disabled={disabled}><legend>Investigation work</legend>
    <p>Keep your work from all sessions and both sources. Your written responses and evidence will be reviewed together.</p>
    {Array.from({ length: question.investigation.sessionCount }, (_, index) => <label key={`session-${index}`}>Session {index + 1}
      <textarea rows={3} maxLength={1000} value={value.sessions?.[index] || ''} onChange={event => {
        const sessions = Array.from({ length: question.investigation.sessionCount }, (_, i) => value.sessions?.[i] || '');
        sessions[index] = event.target.value; set('sessions', sessions);
      }} /></label>)}
    {Array.from({ length: question.investigation.comparisonOptionCount }, (_, index) => <label key={`option-${index}`}>Option {index + 1} compared
      <textarea rows={2} maxLength={1000} value={value.optionsCompared?.[index] || ''} onChange={event => {
        const options = Array.from({ length: question.investigation.comparisonOptionCount }, (_, i) => value.optionsCompared?.[i] || '');
        options[index] = event.target.value; set('optionsCompared', options);
      }} /></label>)}
    {question.investigation.sourceIds.map((resourceId, index) => {
      const sourceLine = question.instructions?.find(line => line.startsWith('Use:'))?.replace(/^Use:\s*/, '').replace(/\.$/, '');
      const label = sourceLine?.split(';')[index]?.trim() || `Source ${index + 1}`;
      return <label key={resourceId}>Source reference: {label}<textarea rows={2} maxLength={1000}
        value={value.sources?.find(source => source.resourceId === resourceId)?.reference || ''} onChange={event => {
          const sources = question.investigation.sourceIds.map(id => ({ resourceId: id, reference: value.sources?.find(source => source.resourceId === id)?.reference || '' }));
          sources[index].reference = event.target.value; set('sources', sources);
        }} /></label>;
    })}
    {textFields.map(([key, label]) => <label key={key}>{label}<textarea rows={3} maxLength={2000} value={value[key] || ''} onChange={event => set(key, event.target.value)} /></label>)}
  </fieldset>;
}

export default function LearningRun({ kind, displayTitle, identity, sectorName, missionNumber, startPath, existingRunId, restart, previousRunId, onBack, onExploration, onProgress, onGuard, nextMission, onNextMission, sectorCompleted, onNexus, accessBlocked, accessVersion, onRefreshAccess }) {
  const state = useRun({ kind, startPath, existingRunId, restart, previousRunId, onProgress, accessBlocked, accessVersion, onRefreshAccess });
  const { data, error, saveState, submitting, loadingPhase, queue, flush, prepareLeave, leave, submit, reload, restricted } = state;
  const [page, setPage] = useState(0);
  const initialized = useRef(null);
  useEffect(() => {
    if (['COMPLETED', 'PENDING_REVIEW'].includes(data?.run.status)) window.scrollTo({ top: 0, behavior: 'auto' });
  }, [data?.run.status]);
  useEffect(() => { onGuard?.(prepareLeave); return () => onGuard?.(null); }, [prepareLeave, onGuard]);
  useEffect(() => {
    if (!data || initialized.current === data.run.runId) return;
    initialized.current = data.run.runId;
    const sections = data.definition.sections;
    const index = sections ? sections.findIndex(section => section.id === data.run.currentStep)
      : data.definition.questions.findIndex(question => question.id === data.run.currentQuestionId || question.responses?.some(response => response.id === data.run.currentQuestionId));
    setPage(Math.max(0, index));
  }, [data]);
  if (restricted) return <main className="page"><section className="card remote-loading" role="status"><h1>Sector access changed</h1><p>Your teacher has not enabled this sector for your class.</p><p>Your previously saved progress is kept. Any unsaved edits stay in this tab while you wait for access to be restored.</p><div className="cta-row"><button type="button" className="btn" onClick={() => leave(onNexus || onBack)}>Back to the Nexus</button><button type="button" className="btn secondary" onClick={() => onRefreshAccess?.().then(() => { if (!data) reload(); }).catch(() => {})}>Check access again</button></div></section></main>;
  if (!data && !error) return <DelayedBeaconLoading identity={identity} variant={loadingPhase} name={displayTitle} onBack={onBack} />;
  if (!data) return <main className="page"><section className="card remote-loading" role="alert">
    <h1>Unable to open your saved work</h1>
    {error && <><p>{error.message}</p><button type="button" className="btn" onClick={reload}>Retry</button></>}
    <button type="button" className="btn secondary" onClick={onBack}>Back</button>
  </section></main>;
  const { run, definition, answers } = data;
  const completed = run.status === 'COMPLETED';
  const pendingReview = run.status === 'PENDING_REVIEW';
  const reviewRun = definition.questions?.some(question => question.type === 'investigation') || false;
  const editable = ['IN_PROGRESS', 'CHANGES_REQUESTED'].includes(run.status) && saveState !== 'conflict';
  const sections = definition.sections;
  const totalPages = sections ? sections.length : definition.questions.length;
  const current = sections ? sections[page] : definition.questions[page];
  const pageQuestions = sections ? current.questions : [current];
  const progress = questionProgress(definition, answers);
  const isMission = kind === 'MISSION';
  // Older scored runs only saved an overall score; use the same summary for them.
  if (isMission && completed && (Array.isArray(run.result?.questionResults) || (!reviewRun && run.result?.maximumScore > 0))) {
    return <MissionSummary run={run} definition={definition} answers={answers} identity={identity}
      title={definition.title || displayTitle || 'Mission'} sectorName={sectorName || definition.sectorId} missionNumber={missionNumber}
      onRunChange={state.replaceRun} onBack={() => leave(onBack)}
      onExploration={skill => leave(() => onExploration ? onExploration(skill, run.runId) : onBack())}
      onNextMission={nextMission && !sectorCompleted ? () => leave(() => onNextMission(nextMission.id)) : null} />;
  }
  const statusLabels = { saved: 'All changes saved', unsaved: 'Unsaved changes', saving: 'Saving…', error: 'Changes not saved', conflict: 'Saved work changed in another session' };
  const answer = (id, value) => queue({ answers: { [id]: value } });
  const changePage = next => {
    setPage(next);
    if (editable) queue(sections ? { currentStep: sections[next].id } : { currentQuestionId: definition.questions[next].id });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };
  return <main className={`page remote-run ${isMission ? 'remote-mission' : 'remote-assessment'}`}>
    <div className="remote-run-toolbar"><button type="button" className="btn secondary" onClick={() => leave(onBack)}>← Save and return</button>
      {editable && <span role="status" aria-live="polite" className={`save-indicator save-${saveState}`}>{statusLabels[saveState]}</span>}</div>
    <header className="section-title remote-run-heading"><div><p className="remote-run-context">{kind === 'ASSESSMENT' ? 'Pre-assessment' : `${definition.sectorId} · ${definition.difficultyLabel}`}</p>
      <h1>{definition.title || displayTitle || 'Mission'}</h1><p>{sections ? `Part ${page + 1} of ${totalPages}` : `Activity ${page + 1} of ${totalPages}`}</p></div></header>
    {error && <section className="callout remote-error" role="alert"><p>{error.message}</p>
      {saveState === 'error' && <button type="button" className="btn" onClick={() => flush().catch(() => {})}>Retry save</button>}
      {saveState === 'conflict' && <button type="button" className="btn" onClick={reload}>Reload latest saved work</button>}
    </section>}
    {(completed || pendingReview) && <section className="card remote-result" aria-label="Submission result">
      <div className="remote-result-heading"><h2>{completed ? 'Completed' : 'Submitted for review'}</h2>
      </div>
      {run.result?.maximumScore > 0 && <div className="remote-score-summary">
        <div><p className="remote-score-label">Your score</p><p className="remote-score">{run.result.score} / {run.result.maximumScore} <span>points</span></p></div>
        <div className="remote-score-percentage"><strong>{run.result.percentage}%</strong><span>Overall score</span></div>
        <progress className="remote-score-track" aria-label="Overall score" value={run.result.score} max={run.result.maximumScore} />
      </div>}
      {pendingReview && <p>{reviewRun ? 'Your responses and investigation work are saved. Completion will be updated after review.' : 'Your submission is saved. Completion will be updated after review.'}</p>}
      {run.result?.feedback && <p>{run.result.feedback}</p>}
      {completed && kind === 'MISSION' && nextMission && !sectorCompleted && <div className="cta-row"><button type="button" className="btn" onClick={() => leave(() => onNextMission(nextMission.id))}>Go to next mission</button></div>}
    </section>}
    {reviewRun && run.status === 'CHANGES_REQUESTED' && <section className="callout"><h2>Changes requested</h2><p>{run.result?.feedback || 'Review your investigation and submit the updated work.'}</p></section>}
    <div className="remote-run-layout"><div className="remote-run-work">
    <section className="remote-question-progress" aria-label={isMission ? 'Mission progress' : 'Assessment progress'}>
      <div className="remote-progress-labels"><strong>{isMission ? 'Mission progress' : 'Assessment progress'}</strong><span aria-live="polite" aria-atomic="true">{progress.answered} of {progress.total} questions answered <span className="remote-progress-remaining">· {progress.remaining} left</span></span></div>
      <progress value={progress.answered} max={progress.total || 1} aria-label="Questions answered" />
      {current.type === 'investigation' && <p>Progress counts written responses. Complete the investigation work before submitting.</p>}
    </section>
    {sections && <nav className="remote-section-nav" aria-label="Assessment parts">{sections.map((section, index) => <button type="button" key={section.id} className={`btn ${page === index ? '' : 'secondary'}`} aria-current={page === index ? 'step' : undefined} onClick={() => changePage(index)}>{section.title}</button>)}</nav>}
    {sections && page === 0 && <section className="card remote-introduction">
      {definition.instructions.map((instruction, index) => <p key={index}>{instruction}</p>)}
      <p>You can save and return before submitting. Your full baseline can be submitted once.</p>
      <div className="form-row">{definition.participantFields.map(field => <Question key={field.id} question={{ ...field, id: `participant:${field.id}`, prompt: field.label }} value={answers[`participant:${field.id}`]} disabled={!editable} onChange={value => answer(`participant:${field.id}`, value)} />)}</div>
    </section>}
    {sections && <section className="remote-section-intro"><h2>{current.title}</h2>{current.instructions.map((instruction, index) => <p key={index}>{instruction}</p>)}</section>}
    {pageQuestions.map(question => <section className="card remote-question-card" key={question.id}>
      {(question.stimulusIds || []).map(id => <ContentBlocks key={id} runId={run.runId} blocks={definition.stimuli.find(stimulus => stimulus.id === id)?.content} />)}
      {question.type === 'investigation' ? <>
        <h2>{question.prompt}</h2>{question.instructions.map((instruction, index) => <p key={index}>{instruction}</p>)}
        {question.responses.map(response => <Question key={response.id} question={response} value={answers[response.id]} disabled={!editable} onChange={value => answer(response.id, value)} runId={run.runId} />)}
        <Evidence question={question} value={data.investigations[question.id]} disabled={!editable} onChange={value => queue({ investigations: { [question.id]: value } })} />
      </> : <Question question={question} value={answers[question.id]} disabled={!editable} onChange={value => answer(question.id, value)}
        scale={definition.scales?.find(scale => scale.id === question.scaleId)} answers={answers} onAnswer={answer} runId={run.runId} />}
    </section>)}
    <footer className="remote-run-toolbar"><button type="button" className="btn secondary" disabled={page === 0} onClick={() => changePage(page - 1)}>Previous</button>
      {page < totalPages - 1 ? <button type="button" className="btn" onClick={() => changePage(page + 1)}>Continue</button> : editable && <button type="button" className="btn" disabled={submitting} onClick={submit}>{submitting ? 'Submitting…' : kind === 'ASSESSMENT' ? 'Submit full baseline' : 'Submit mission'}</button>}
    </footer>
    </div>{isMission && <MissionBeacon key={`${run.runId}:${current.id}`} identity={identity} question={current}
      state={submitting ? 'think' : completed ? 'celebrate' : pendingReview ? 'idle' : 'listen'}
      message={pendingReview ? 'Your work is saved and ready for review.' : completed ? 'Mission complete! Well done finishing your investigation.' : undefined} />}</div>
  </main>;
}
