import { useCallback, useEffect, useRef, useState } from 'react';
import CharacterBuilder from './CharacterBuilderGenerated';
import StudentClass from './StudentClass';
import { createProfileSaveQueue } from '../../api/profileSaveQueue';

const savedFields = ['name', 'avatarDesign', 'beaconDesign', 'beacon', 'theme'];
export default function Identity({ profile, onSave, onContinue, baseline, onClassChange, onGuard, onBeaconPreview }) {
  // Beacon autosaves refresh the server profile without resetting other form edits.
  const [draft, setDraft] = useState(profile);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [beaconSave, setBeaconSave] = useState({ status: 'idle', error: null });
  const mounted = useRef(false);
  const timer = useRef(null);
  const saveRef = useRef(onSave);
  saveRef.current = onSave;
  const queue = useRef(null);
  if (!queue.current) queue.current = createProfileSaveQueue(profile, (...args) => saveRef.current(...args), next => {
    if (mounted.current) setBeaconSave(next);
  });
  const flushBeacon = useCallback(() => { clearTimeout(timer.current); return queue.current.flushBeacon(); }, []);
  useEffect(() => {
    mounted.current = true;
    const beforeUnload = event => { if (queue.current.hasPending()) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', beforeUnload);
    return () => { mounted.current = false; clearTimeout(timer.current); window.removeEventListener('beforeunload', beforeUnload); };
  }, []);
  useEffect(() => { onGuard?.(flushBeacon); return () => onGuard?.(null); }, [onGuard, flushBeacon]);
  useEffect(() => () => onBeaconPreview?.(null), [onBeaconPreview]);
  const changeBeacon = useCallback(design => {
    onBeaconPreview?.(design);
    queue.current.queueBeacon(design);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => flushBeacon().catch(() => {}), 400);
  }, [flushBeacon, onBeaconPreview]);
  const save = async () => {
    setSaving(true); setStatus('');
    clearTimeout(timer.current);
    try { await queue.current.saveIdentity(Object.fromEntries(savedFields.filter(key => draft[key] !== undefined).map(key => [key, draft[key]]))); setStatus('Identity saved.'); return true; }
    catch (error) { setStatus(error.message); return false; } finally { setSaving(false); }
  };
  return <main className="page"><header className="section-title"><div><h1>Build Your Nexus Identity</h1><p>Your profile and appearance are saved to your account.</p></div></header>
    <div className="grid cols-3 identity-layout"><div className="card identity-avatar-card"><CharacterBuilder kind="avatar" identity={draft} setIdentity={setDraft} disabled={saving} />
      <CharacterBuilder kind="beacon" identity={draft} setIdentity={setDraft} disabled={saving}
        onBeaconChange={changeBeacon} onBeaconDone={flushBeacon} beaconSave={beaconSave} /></div>
      <section className="card identity-details-card" style={{ gridColumn: 'span 2' }}>
        <StudentClass
          onClassChange={onClassChange}
          nameField={<label htmlFor="identity-name">Name<input id="identity-name" autoComplete="name" value={draft.name || ''} disabled={saving} maxLength={200} onChange={event => setDraft(current => ({ ...current, name: event.target.value }))} /></label>}
          identityActions={<><div className="cta-row"><button type="button" className="btn" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save identity'}</button><button type="button" className="btn secondary" disabled={saving} onClick={async () => { if (await save()) onContinue(); }}>Save and go to the Nexus</button></div>{status && <p role="status">{status}</p>}</>}
        />
        <div className="callout"><strong>Pre-assessment</strong><p>{baseline?.submittedAt ? 'Your full baseline has been submitted.' : baseline?.activeRunId ? 'Your baseline draft is saved and ready to continue.' : 'Your baseline is ready to begin.'}</p></div>
    </section></div></main>;
}
