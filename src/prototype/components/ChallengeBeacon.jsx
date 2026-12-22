import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Footprints, Radio, Shirt, Trophy, Zap } from 'lucide-react';
import { requestKey } from '../../api/client';
import AnimatedBeacon from '../../components/beacon/AnimatedBeacon';
import { BeaconForfeitStatus, useBeaconChallenge } from '../../components/beacon/ChallengeContext';
import { FORFEIT_LABELS } from '../../components/beacon/challengeState';
import { challengeSectors, filterChallengeSkills } from '../../components/beacon/challengeSkills';
import './challenge-beacon.css';

const stakes = [
  { id: 'shoes', label: 'His shoes', Icon: Footprints, description: 'My favorite sneakers? Eight correct and I go without them for two hours!' },
  { id: 'antenna', label: 'His antenna glow', Icon: Radio, description: 'My antenna glow is on the line. Beat me and it goes dark for two hours.' },
  { id: 'shirt', label: 'His shirt', Icon: Shirt, description: 'My shirt? Challenge accepted! Eight correct and you will see my robot chassis for two hours.' },
];
const clock = seconds => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');

function Partner({ identity, state, message, eventKey }) {
  return <aside className="challenge-panel challenge-partner" aria-label="Your challenge partner">
    <h2>Your challenge partner</h2>
    <AnimatedBeacon identity={identity} state={state} celebrationKey={eventKey} restingState="idle" className="challenge-beacon" />
    <p className="challenge-speech">{message}</p><BeaconForfeitStatus />
  </aside>;
}

export default function ChallengeBeacon({ identity, onBack, onGuard }) {
  const { state: saved, loading, error: serviceError, refresh, serverNow, loadChallenge, startChallenge, answerChallenge, completeChallenge } = useBeaconChallenge();
  const skills = saved.catalog?.skills || [];
  const [skillId, setSkillId] = useState('');
  const [skillQuery, setSkillQuery] = useState('');
  const [skillSector, setSkillSector] = useState('');
  const visibleSkills = filterChallengeSkills(skills, skillQuery, skillSector);
  const sectorOptions = challengeSectors(skills);
  const [limit, setLimit] = useState(300);
  const [stakeId, setStakeId] = useState('shoes');
  const [phase, setPhase] = useState('setup');
  const [countdown, setCountdown] = useState(3);
  const [run, setRun] = useState(null);
  const runRef = useRef(null);
  const finished = useRef(null);
  const inFlight = useRef(null);
  const finishing = useRef(null);
  const expiredOnce = useRef(null);
  const answerRequest = useRef(null);
  const finishRequest = useRef(null);
  const startRequest = useRef(null);
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState('');
  const [now, setNow] = useState(serverNow);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [resumeAttempt, setResumeAttempt] = useState(0);
  const headingRef = useRef(null);
  const moved = useRef(false);
  const skill = skills.find(item => item.id === skillId) || skills[0];
  const stake = stakes.find(item => item.id === stakeId);
  const commitRun = useCallback(response => {
    const next = { ...response.run, questions: response.questions };
    runRef.current = next; setRun(next); setNow(serverNow());
    setSkillId(next.skillId); setStakeId(next.stakeId); setLimit(next.timeLimit);
    if (next.status !== 'IN_PROGRESS') {
      finished.current = next.runId;
      setResult({ ...next.result, questions: response.review, answers: next.answers });
      moved.current = true; setPhase('result');
    }
    return next;
  }, [serverNow]);
  useEffect(() => {
    if (phase === 'setup' && !busy && (!saved.activeRunId || finished.current === saved.activeRunId) &&
      !visibleSkills.some(item => item.id === skillId)) setSkillId(visibleSkills[0]?.id || '');
  }, [skillId, visibleSkills, phase, busy, saved.activeRunId]);

  const finish = useCallback(reason => {
    if (finishing.current) return finishing.current;
    if (!runRef.current || finished.current === runRef.current.runId) return Promise.resolve();
    const job = (async () => {
      if (inFlight.current) await inFlight.current;
      const current = runRef.current;
      setBusy('finish'); setError('');
      const body = { expectedVersion: current.rev, reason };
      const fingerprint = JSON.stringify({ runId: current.runId, ...body });
      if (finishRequest.current?.fingerprint !== fingerprint) finishRequest.current = { fingerprint, key: requestKey() };
      try {
        const response = await completeChallenge(current.runId, body, finishRequest.current.key);
        commitRun(response);
      } catch (failure) {
        if (failure.code === 'VERSION_CONFLICT' || failure.code === 'CHALLENGE_FINISHED') {
          const latest = await loadChallenge(current.runId).catch(() => null);
          if (latest && commitRun(latest).status !== 'IN_PROGRESS') { setError(''); return; }
        }
        setError('Your result has not been confirmed. ' + failure.message + ' Choose Save results to retry.');
        throw failure;
      } finally { setBusy(''); }
    })().finally(() => { finishing.current = null; });
    finishing.current = job;
    return job;
  }, [completeChallenge, commitRun, loadChallenge]);

  useEffect(() => {
    if (loading || serviceError || phase !== 'setup' || !saved.activeRunId || finished.current === saved.activeRunId) return;
    let active = true;
    setBusy('resume'); setError('');
    loadChallenge(saved.activeRunId).then(response => {
      if (!active) return;
      const next = commitRun(response);
      if (next.status === 'IN_PROGRESS') {
        const cursor = Math.min(9, next.answers.length);
        setIndex(cursor); setChoice(next.answers[cursor]?.answerId || ''); setBusy(''); moved.current = true; setPhase('play');
      }
    }).catch(failure => { if (active) setError('Unable to resume your challenge. ' + failure.message); })
      .finally(() => { if (active) setBusy(''); });
    return () => { active = false; };
  }, [loading, serviceError, saved.activeRunId, phase, loadChallenge, commitRun, resumeAttempt]);

  const start = () => {
    finished.current = null; expiredOnce.current = null; startRequest.current = requestKey();
    setCountdown(3); setError(''); moved.current = true; setPhase('countdown');
  };
  useEffect(() => {
    if (phase !== 'countdown') return;
    let active = true;
    const timer = window.setTimeout(async () => {
      if (countdown > 1) { setCountdown(countdown - 1); return; }
      setBusy('start');
      try {
        const response = await startChallenge({ skillId, stakeId, timeLimit: limit }, startRequest.current);
        if (!active) return;
        const next = commitRun(response);
        setIndex(Math.min(9, next.answers.length)); setChoice(''); moved.current = true; setPhase('play');
      } catch (failure) { if (active) { setError('Unable to start the challenge. ' + failure.message); setPhase('setup'); refresh().catch(() => {}); } }
      finally { if (active) setBusy(''); }
    }, 1000);
    return () => { active = false; window.clearTimeout(timer); };
  }, [phase, countdown, skillId, stakeId, limit, startChallenge, commitRun, refresh]);
  useEffect(() => {
    if (phase !== 'play' || !run?.deadline) return;
    const tick = () => {
      const current = serverNow(); setNow(current);
      if (current >= runRef.current.deadline && expiredOnce.current !== runRef.current.runId) {
        expiredOnce.current = runRef.current.runId; finish('expired').catch(() => {});
      }
    };
    tick();
    const timer = window.setInterval(tick, 250);
    window.addEventListener('focus', tick);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', tick); };
  }, [phase, run?.deadline, finish, serverNow]);
  const prepareLeave = useCallback(async () => {
    if (phase !== 'play' || finished.current === runRef.current?.runId) return;
    if (!window.confirm('Leave this challenge? This attempt will end without XP or a Beacon forfeit.')) {
      const failure = new Error('Navigation cancelled.'); failure.code = 'NAVIGATION_CANCELLED'; throw failure;
    }
    await finish('abandoned');
  }, [phase, finish]);
  useEffect(() => { onGuard?.(prepareLeave); return () => onGuard?.(null); }, [prepareLeave, onGuard]);
  useEffect(() => {
    if (phase !== 'play') return;
    const beforeUnload = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [phase]);
  useEffect(() => {
    if (!moved.current) return;
    headingRef.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0, behavior: 'auto' });
  }, [phase, index]);

  const checkOrNext = async () => {
    if (busy || inFlight.current || finishing.current) return;
    const current = runRef.current;
    if ((error && current.answers.length === 10) || (current.deadline && serverNow() >= current.deadline)) {
      await finish(current.deadline && serverNow() >= current.deadline ? 'expired' : 'completed').catch(() => {}); return;
    }
    if (current.answers[index]) {
      if (index === 9) await finish('completed').catch(() => {});
      else { moved.current = true; setIndex(index + 1); setChoice(''); setError(''); }
      return;
    }
    if (!choice) return;
    setBusy('answer'); setError('');
    const body = { expectedVersion: current.rev, questionId: current.questions[index].id, answerId: choice };
    const fingerprint = JSON.stringify({ runId: current.runId, ...body });
    if (answerRequest.current?.fingerprint !== fingerprint) answerRequest.current = { fingerprint, key: requestKey() };
    let expired = false;
    const job = answerChallenge(current.runId, body, answerRequest.current.key).then(commitRun).catch(async failure => {
      if (failure.code === 'CHALLENGE_EXPIRED') { expired = true; return; }
      if (failure.code === 'VERSION_CONFLICT' || failure.code === 'CHALLENGE_FINISHED' || failure.code === 'ANSWER_LOCKED') {
        const latest = await loadChallenge(current.runId).catch(() => null);
        if (latest) { const next = commitRun(latest); setChoice(next.answers[index]?.answerId || ''); }
      }
      setError('Your answer has not been confirmed. ' + failure.message + ' Try again.');
    }).finally(() => { inFlight.current = null; setBusy(''); });
    inFlight.current = job;
    await job;
    if (expired) await finish('expired').catch(() => {});
  };
  const setup = () => { moved.current = true; setPhase('setup'); setError(''); };
  const end = () => { if (!busy && window.confirm('End this attempt? No XP or Beacon forfeit will be awarded.')) finish('abandoned').catch(() => {}); };
  const question = run?.questions[index];
  const answer = run?.answers[index];
  const remaining = run?.deadline ? Math.max(0, Math.ceil((run.deadline - now) / 1000)) : null;
  const correct = run?.answers.filter(item => item.correct).length || 0;

  if (!saved.catalog || loading) return <main className="page challenge-page">
    <button type="button" className="challenge-back" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /> Back to the Nexus</button>
    <section className="challenge-panel" aria-busy={loading}><h1>Challenge Beacon</h1>
      {loading ? <p role="status">Loading your saved XP and challenges…</p> : <><p role="alert">Unable to load challenges. {serviceError?.message}</p><button type="button" className="challenge-action" onClick={() => refresh().catch(() => {})}>Retry</button></>}
    </section></main>;

  return <main className="page challenge-page">
    <button type="button" className="challenge-back" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /> Back to the Nexus</button>
    <header className="challenge-header"><div><h1>Challenge Beacon</h1><p>Take on ten questions and try to beat your Beacon.</p></div>
      <div className="challenge-total"><Zap size={20} aria-hidden="true" /><div><strong>{saved.totalXp}</strong><span>Total XP</span></div></div></header>
    {saved.catalog?.temporary && <div className="challenge-prototype"><span>Temporary questions</span><p>The service is using the earlier sample banks. The updated question bank will appear after backend deployment.</p></div>}
    <p className="challenge-muted">{saved.missionXp} mission XP · {saved.challengeXp} challenge XP. Your best verified result per mission difficulty counts; improving it adds only the difference.</p>
    {serviceError && <p className="challenge-error" role="alert">Unable to refresh your XP. {serviceError.message} <button type="button" className="challenge-action" onClick={() => refresh().catch(() => {})}>Retry</button></p>}
    {error && <p className="challenge-error" role="alert">{error}</p>}

    {phase === 'setup' && <>
      <div className="challenge-layout">
        <section className="challenge-panel"><h2 ref={headingRef} tabIndex={-1}>Choose your challenge</h2>
          <p className="challenge-muted">{skills.length} skills · {skills.reduce((sum, item) => sum + (item.questionCount || 0), 0)} questions. Each round covers ten questions in one skill.</p>
          <label htmlFor="challenge-skill-search">Find a skill</label>
          <input id="challenge-skill-search" type="search" value={skillQuery} disabled={Boolean(busy)} onChange={event => setSkillQuery(event.target.value)} placeholder="Search by skill, ID, or sector" />
          <label htmlFor="challenge-sector">Sector</label>
          <select id="challenge-sector" value={skillSector} disabled={Boolean(busy)} onChange={event => setSkillSector(event.target.value)}><option value="">All sectors</option>{sectorOptions.map(name => <option key={name} value={name}>{name}</option>)}</select>
          <label htmlFor="challenge-skill">Quantitative reasoning skill</label>
          <select id="challenge-skill" value={skillId} disabled={Boolean(busy) || !visibleSkills.length} onChange={event => setSkillId(event.target.value)}>{!visibleSkills.length && <option value="">No matching skills</option>}{visibleSkills.map(item => <option key={item.id} value={item.id}>{item.id}: {item.name}</option>)}</select>
          <p className="challenge-muted" aria-live="polite">{visibleSkills.length} of {skills.length} skills{skill && visibleSkills.length ? ` · ${skill.name}${skill.sectors?.length ? ` · ${skill.sectors.join(', ')}` : ''}` : ''}</p>
          <label htmlFor="challenge-time">Challenge time</label>
          <select id="challenge-time" value={limit} disabled={Boolean(busy)} onChange={event => setLimit(Number(event.target.value))}>
            <option value={300}>Standard · 5 minutes</option><option value={600}>Extended · 10 minutes</option><option value={0}>Untimed · same XP rewards</option>
          </select>
          <dl className="challenge-facts"><div><dt>Questions</dt><dd>10</dd></div><div><dt>To win</dt><dd>8 correct</dd></div><div><dt>Maximum</dt><dd>100 XP</dd></div></dl>
          <div className="challenge-rewards"><Zap size={18} aria-hidden="true" /><p>8 correct = <strong>50 XP</strong> · 9 = <strong>75 XP</strong> · 10 = <strong>100 XP</strong></p></div>
          <p className="challenge-muted">Below eight correct earns no XP. Your best daily reward per skill counts; a better result adds only the difference. The reward day resets at midnight UTC. Timed and untimed rounds earn the same rewards.</p>
          <button type="button" className="challenge-action primary" disabled={Boolean(busy) || Boolean(serviceError) || !skillId} onClick={() => saved.activeRunId && saved.activeRunId !== finished.current ? setResumeAttempt(value => value + 1) : start()}>{busy === 'resume' ? 'Resuming saved challenge…' : saved.activeRunId && saved.activeRunId !== finished.current ? 'Resume saved challenge' : 'Start challenge'} <ArrowRight size={18} aria-hidden="true" /></button>
          <p className="challenge-muted">On the line: {FORFEIT_LABELS[stakeId].toLowerCase()} for two hours. Your own XP is never at risk.</p>
        </section>
        <aside className="challenge-panel challenge-arena" aria-label="Choose what Beacon loses">
          <h2>Ready to take me on?</h2><AnimatedBeacon identity={identity} state="idle" className="challenge-beacon" />
          <h3>If you win, Beacon loses…</h3><p className="challenge-muted">Choose one before you start.</p>
          <div className="challenge-stakes" role="group" aria-label="Choose Beacon’s forfeit">{stakes.map(({ id, label, Icon }) => <button key={id} type="button" disabled={Boolean(busy)} aria-pressed={stakeId === id} onClick={() => setStakeId(id)}>
            <Icon size={28} aria-hidden="true" /><span>{label}</span>{stakeId === id && <Check size={16} className="challenge-stake-check" aria-hidden="true" />}
          </button>)}</div>
          <p className="challenge-speech" role="status">{stake.description}</p>
          <p className="challenge-muted">A win removes this item everywhere Beacon appears for two hours. Winning it again restarts that item’s timer. Your saved colors are kept.</p><BeaconForfeitStatus />
        </aside>
      </div>
      <section className="challenge-panel challenge-history"><h2>Your challenge history</h2><p className="challenge-muted">Your saved personal bests and rounds played.</p>
        <div className="challenge-table-scroll"><table><thead><tr><th scope="col">Skill</th><th scope="col">Best score</th><th scope="col">Rounds played</th></tr></thead>
          <tbody>{visibleSkills.map(item => { const stats = saved.skillStats[item.id] || {}; return <tr key={item.id}><th scope="row">{item.name}</th><td>{stats.bestCorrect == null ? 'Not yet played' : stats.bestCorrect * 10 + '%'}</td><td>{stats.rounds || 0}</td></tr>; })}</tbody>
        </table></div>
      </section>
    </>}

    {phase === 'countdown' && <section className="challenge-panel challenge-countdown-panel"><h2 ref={headingRef} tabIndex={-1}>Get ready!</h2><p>{skill?.name} · {FORFEIT_LABELS[stakeId].toLowerCase()} on the line</p>
      <div className="challenge-countdown" role="status" aria-live="polite">{busy === 'start' ? '…' : countdown}</div><p>{busy === 'start' ? 'Opening your challenge…' : 'Eight correct answers to win.'}</p>
      <button type="button" className="challenge-action" disabled={Boolean(busy)} onClick={setup}>Cancel</button>
    </section>}

    {phase === 'play' && run && <div className="challenge-layout">
      <section className="challenge-panel challenge-question" aria-busy={Boolean(busy)}>
        <div className="challenge-question-top"><h2 ref={headingRef} tabIndex={-1}>Question {index + 1} of 10</h2><span className={'challenge-timer' + (remaining !== null && remaining <= 30 ? ' urgent' : '')} role="timer" aria-label={remaining === null ? 'Untimed challenge' : remaining + ' seconds remaining'}>{remaining === null ? 'Untimed' : clock(remaining)}</span></div>
        <progress max={10} value={run.answers.length} aria-label="Challenge progress" />
        <div className="challenge-question-meta"><span>{correct} correct · 8 needed to win</span><span>{question.sector} · {run.skillName}</span></div>
        {remaining !== null && remaining <= 30 && <p className="challenge-time-warning" role="status">{remaining === 0 ? 'Time has expired. Save your results to finish.' : 'Thirty seconds or less remaining.'}</p>}
        <fieldset className="challenge-options" disabled={Boolean(answer) || Boolean(busy) || remaining === 0}><legend>{question.prompt}</legend>
          {question.options.map((option, optionIndex) => <label key={option.id} className={'challenge-option' + (choice === option.id ? ' selected' : '') + (answer?.answerId === option.id ? answer.correct ? ' correct' : ' incorrect' : '')}>
            <input type="radio" name={'challenge-' + question.id} value={option.id} checked={choice === option.id} onChange={() => setChoice(option.id)} />
            <span className="challenge-letter" aria-hidden="true">{String.fromCharCode(65 + optionIndex)}</span><span>{option.text}</span>
            {answer?.correct && option.id === answer.answerId && <Check size={18} aria-label="Correct answer" />}
          </label>)}
        </fieldset>
        {answer && <p className={'challenge-feedback' + (answer.correct ? ' correct' : '')} role="status">{answer.correct ? 'Correct! Keep going.' : 'Not quite. Keep going; you can review this after the round.'}</p>}
        <div className="challenge-actions"><button type="button" className="challenge-action primary" disabled={Boolean(busy) || !choice && remaining !== 0} onClick={checkOrNext}>{busy === 'answer' ? 'Checking…' : busy === 'finish' ? 'Saving results…' : remaining === 0 || error && run.answers.length === 10 ? 'Save results' : answer ? index === 9 ? 'See results' : 'Next question' : 'Check answer'}</button>
          <button type="button" className="challenge-action" disabled={Boolean(busy)} onClick={end}>End challenge</button></div>
      </section>
      <Partner identity={identity} state={busy ? 'think' : answer ? answer.correct ? 'celebrate' : 'encourage' : 'listen'} eventKey={run.runId + ':' + index}
        message={answer ? answer.correct ? 'Nice reasoning! Ready for the next one?' : 'You can do it. Stay with the evidence and keep going.' : 'Take your time and focus on the data. You’ve got this.'} />
    </div>}

    {phase === 'result' && result && <div className="challenge-layout">
      <section className="challenge-panel challenge-result"><p className="challenge-muted">{result.reason === 'expired' ? 'Time expired' : result.reason === 'abandoned' ? 'Attempt ended' : 'Round complete'} · {run.skillName}</p>
        <h2 ref={headingRef} tabIndex={-1}>{result.won ? 'You beat Beacon!' : result.reason === 'abandoned' ? 'Come back when you’re ready' : 'Keep practicing. A rematch is waiting.'}</h2>
        <p className="challenge-score">{result.correct}<span> / 10 correct</span></p>
        <div className="challenge-earned"><Zap size={24} aria-hidden="true" /><strong>+{result.xpAdded} XP</strong><span>added to your total</span></div>
        <p>{result.reward > result.xpAdded ? 'This result is worth ' + result.reward + ' XP. Today’s earlier reward is already credited, so this round adds ' + result.xpAdded + ' new XP.'
          : result.won ? 'Your challenge reward is saved to your account.' : result.reason === 'abandoned' ? 'Ended attempts earn no XP and do not change Beacon’s appearance.' : 'Eight correct answers are needed to win XP. Your earlier XP is unchanged.'}</p>
        {result.won && <div className="challenge-forfeit-result"><Trophy size={22} aria-hidden="true" /><div><h3>Beacon forfeits his {FORFEIT_LABELS[result.stakeId].toLowerCase()}</h3>
          <p>It stays off across the app until <time dateTime={new Date(result.forfeitUntil).toISOString()}>{new Date(result.forfeitUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>. Then your saved appearance returns automatically.</p></div></div>}
        <p className="challenge-muted">{result.answers.length} of 10 answered · {clock(result.elapsed)} used · {saved.totalXp} total XP</p>
        <div className="challenge-actions"><button type="button" className="challenge-action primary" onClick={setup}>Challenge again</button><button type="button" className="challenge-action" onClick={() => { moved.current = true; setPhase('review'); }}>Review answers</button></div>
      </section>
      <Partner identity={identity} state={result.won ? 'celebrate' : result.reason === 'abandoned' ? 'idle' : 'encourage'} eventKey={result.id + ':result'}
        message={result.won ? 'You got me! My ' + FORFEIT_LABELS[result.stakeId].toLowerCase() + ' is yours for two hours. Well played!' : 'Every round is practice. Review the explanations, and try again when you’re ready.'} />
    </div>}

    {phase === 'review' && result && <section className="challenge-panel challenge-review"><h2 ref={headingRef} tabIndex={-1}>Review your challenge</h2>
      {result.questions.map((item, i) => <article key={item.id}>
        <p className="challenge-muted">Question {i + 1} · {item.sector}</p><h3>{item.prompt}</h3>
        <p>Your answer: {item.response ? item.options.find(option => option.id === item.response.answerId)?.text : 'Not answered'}</p>
        <p><strong>Correct answer: {item.options.find(option => option.id === item.correctOptionId).text}</strong></p><p className="challenge-muted">{item.explanation}</p>
      </article>)}
      <div className="challenge-actions"><button type="button" className="challenge-action primary" onClick={() => { moved.current = true; setPhase('result'); }}>Back to results</button><button type="button" className="challenge-action" onClick={setup}>Challenge center</button></div>
    </section>}
  </main>;
}
