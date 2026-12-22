import { useEffect, useRef, useState } from 'react';
import { api, segment } from '../../api/client';
import { classroomWrite } from '../../api/classrooms';
import { Modal } from './FacultyDialogs';
import { DIFFICULTY } from './scoreStats';

export default function SubmissionReset({ classroom, student, initialSector, onClose, onComplete, onWorking }) {
  const path = `/v1/faculty/classes/${segment(classroom.id)}/submission-resets`;
  const [options, setOptions] = useState(null);
  const [sectorId, setSector] = useState(initialSector || '');
  const [missionId, setMission] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [target, setTarget] = useState(student?.id || 'class');
  const [confirmed, setConfirmed] = useState(false);
  const [job, setJob] = useState(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const running = useRef(false);
  const mounted = useRef(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    mounted.current = true;
    let active = true;
    setLoading(true); setError('');
    api(path).then(result => {
      if (!active) return;
      setOptions(result.sectors); setJob(result.job);
      setSector(current => result.sectors.some(item => item.id === current) ? current : result.sectors[0]?.id || '');
    }).catch(failure => { if (active) setError(failure.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; mounted.current = false; };
  }, [path, attempt]);
  const sector = options?.find(item => item.id === sectorId);
  const mission = sector?.missions.find(item => item.id === missionId);
  const selectedStudent = classroom.students.find(item => item.id === target);
  const students = classroom.students.filter(item => item.connected && !item.accessUnavailable);
  const connectedCount = classroom.students.filter(item => item.connected).length;
  const count = target === 'class' ? connectedCount : 1;
  const studentCount = `${count} student${count === 1 ? '' : 's'}`;
  const scope = { sectorId, ...(missionId ? { missionId } : {}), ...(difficulty ? { difficulty } : {}) };
  const resetScope = () => setConfirmed(false);
  const run = async () => {
    if (running.current) return;
    running.current = true; setWorking(true); onWorking(true); setError('');
    let current = job;
    try {
      if (!current) {
        const result = await classroomWrite(path, 'POST', { ...scope, ...(target === 'class' ? {} : { studentId: target }) });
        current = result.job; setJob(current);
      }
      while (current.status !== 'COMPLETED' && mounted.current) {
        const result = await api(`${path}/${segment(current.resetId)}/advance`, {
          method: 'POST', body: { expectedVersion: current.rev },
        });
        current = result.job;
        if (mounted.current) setJob(current);
      }
      if (current.status === 'COMPLETED') await onComplete(current);
    } catch (failure) {
      if (mounted.current) setError(failure.message);
    } finally {
      running.current = false;
      if (mounted.current) setWorking(false);
      onWorking(false);
    }
  };
  const close = () => { if (!working) onClose(); };
  return <Modal title="Reset submissions" description={classroom.name} onClose={close}>
    {loading ? <p role="status">Loading reset options…</p> : job ? <div className="fd-reset-progress">
      <p><strong>{job.studentId ? classroom.students.find(item => item.id === job.studentId)?.name || 'One student' : 'Entire class'}</strong>
        {' · '}{options?.find(item => item.id === job.scope.sectorId)?.name || job.scope.sectorId}
        {job.scope.missionId ? ` · ${options?.find(item => item.id === job.scope.sectorId)?.missions.find(item => item.id === job.scope.missionId)?.title || job.scope.missionId}` : ' · All missions'}
        {' · '}{job.scope.difficulty ? DIFFICULTY[job.scope.difficulty] : 'All difficulties'}</p>
      <p role="status">{job.processed} of {job.targets.length} students processed. {job.deletedRecords} records cleared.</p>
      <progress aria-label="Reset progress" value={job.processed} max={job.targets.length} />
      {job.skipped.length > 0 && <p>{job.skipped.length} students skipped because their membership or access changed.</p>}
      <p className="fd-form-note">An unfinished reset is saved here. Resume it to finish and reopen student learning.</p>
      {error && <p className="faculty-error" role="alert">{error}</p>}
      <div className="fd-dialog-actions"><button type="button" className="fd-button fd-secondary" disabled={working} onClick={close}>Close</button>
        <button type="button" className="fd-button fd-danger-button" disabled={working} onClick={run}>{working ? 'Resetting…' : 'Resume reset'}</button></div>
    </div> : options ? <form className="fd-form" onSubmit={event => { event.preventDefault(); if (confirmed) run(); }}>
      <fieldset disabled={working} className="fd-reset-fields">
        <label>Reset for<select aria-label="Reset for" value={target} onChange={event => { setTarget(event.target.value); resetScope(); }}>
          <option value="class">Entire class ({connectedCount} connected)</option>
          {students.map(item => <option key={item.id} value={item.id}>{item.name} · {item.email}</option>)}
        </select></label>
        <label>Sector<select aria-label="Sector" required value={sectorId} onChange={event => { setSector(event.target.value); setMission(''); setDifficulty(''); resetScope(); }}>
          {!options.length && <option value="">No sectors available</option>}
          {options.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <label>Mission<select aria-label="Mission" value={missionId} onChange={event => { setMission(event.target.value); setDifficulty(''); resetScope(); }}>
          <option value="">Entire sector · all missions</option>
          {sector?.missions.map((item, index) => <option key={item.id} value={item.id}>Mission {index + 1}: {item.title}</option>)}
        </select></label>
        <label>Difficulty<select aria-label="Difficulty" disabled={!missionId} value={difficulty} onChange={event => { setDifficulty(event.target.value); resetScope(); }}>
          <option value="">All difficulties</option>
          {Object.entries(DIFFICULTY).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
      </fieldset>
      <div className="fd-reset-summary" aria-live="polite">
        <strong>{selectedStudent ? selectedStudent.name : `${studentCount} connected to ${classroom.name}`}</strong>
        <p>{sector?.name}{mission ? ` · ${mission.title}` : ' · All missions'} · {difficulty ? DIFFICULTY[difficulty] : 'All difficulties'}</p>
        <p>Clears submissions, drafts, answers, retakes, review records, and completion for this selection.
          {!missionId ? ' Also clears this sector’s check-in moods and check-out reflections.' : ' Sector moods and reflections are kept.'}
          {' '}Profiles, baseline assessments, class membership, and previously earned XP are kept.</p>
      </div>
      <label className="fd-reset-confirm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
        <span>I understand this permanently clears the selected work for {selectedStudent ? selectedStudent.name : studentCount}.</span></label>
      {error && <p className="faculty-error" role="alert">{error}</p>}
      <div className="fd-dialog-actions"><button type="button" className="fd-button fd-secondary" disabled={working} onClick={close}>Cancel</button>
        <button type="submit" className="fd-button fd-danger-button" disabled={!confirmed || !sectorId || !count || working}>{working ? 'Starting…' : 'Reset selected submissions'}</button></div>
    </form> : <><p className="faculty-error" role="alert">{error}</p><button className="fd-button" onClick={() => setAttempt(value => value + 1)}>Retry loading options</button></>}
  </Modal>;
}
