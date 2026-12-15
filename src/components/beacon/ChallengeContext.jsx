import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, requestKey, segment } from '../../api/client';
import { activeForfeits, emptyGamification, FORFEIT_LABELS, readGamificationCache, saveGamificationCache } from './challengeState';

const ChallengeContext = createContext({ state: emptyGamification(), forfeits: {}, loading: false, error: null, refresh: async () => {} });
export const useBeaconChallenge = () => useContext(ChallengeContext);

export function ChallengeProvider({ userId, children }) {
  const [state, setState] = useState(() => readGamificationCache(userId));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const clock = useRef({ serverTime: state.serverTime || Date.now(), received: performance.now() });
  const [now, setNow] = useState(clock.current.serverTime);
  const request = useRef(0);
  const pending = useRef(null);
  const mounted = useRef(true);
  const serverNow = useCallback(() => clock.current.serverTime + performance.now() - clock.current.received, []);
  const syncClock = useCallback(timestamp => {
    if (!Number.isFinite(timestamp)) return;
    clock.current = { serverTime: timestamp, received: performance.now() };
    setNow(timestamp);
  }, []);
  const adopt = useCallback(snapshot => {
    if (!mounted.current) return;
    syncClock(snapshot.serverTime);
    setState(current => ({ ...emptyGamification(), ...current, ...snapshot, catalog: snapshot.catalog || current.catalog }));
    saveGamificationCache(userId, snapshot);
    setError(null);
  }, [syncClock, userId]);
  const refresh = useCallback(() => {
    if (!userId) return Promise.resolve();
    if (pending.current) return pending.current;
    const sequence = ++request.current;
    const job = api('/v1/me/gamification').then(snapshot => {
      if (sequence === request.current) adopt(snapshot);
      return snapshot;
    }).catch(failure => {
      if (mounted.current && sequence === request.current) setError(failure);
      throw failure;
    }).finally(() => {
      pending.current = null;
      if (mounted.current) setLoading(false);
    });
    pending.current = job;
    return job;
  }, [adopt, userId]);
  useEffect(() => {
    mounted.current = true;
    refresh().catch(() => {});
    const visible = () => { if (!document.hidden) refresh().catch(() => {}); };
    const focus = () => { setNow(serverNow()); visible(); };
    const timer = window.setInterval(visible, 30000);
    window.addEventListener('focus', focus);
    document.addEventListener('visibilitychange', visible);
    return () => { mounted.current = false; window.clearInterval(timer); window.removeEventListener('focus', focus); document.removeEventListener('visibilitychange', visible); };
  }, [refresh, serverNow]);
  const forfeits = useMemo(() => activeForfeits(state, now), [state, now]);
  useEffect(() => {
    const expiries = Object.values(forfeits);
    if (!expiries.length) return;
    const timer = window.setTimeout(() => setNow(serverNow()), Math.min(2147483647, Math.max(1, Math.min(...expiries) - serverNow() + 1)));
    return () => window.clearTimeout(timer);
  }, [forfeits, serverNow]);
  const loadChallenge = useCallback(async runId => {
    const response = await api('/v1/challenge-runs/' + segment(runId));
    syncClock(response.serverTime);
    return response;
  }, [syncClock]);
  const startChallenge = useCallback(async (body, key = requestKey()) => {
    const response = await api('/v1/challenges/runs', { method: 'POST', key, body });
    syncClock(response.serverTime);
    setState(current => ({ ...current, activeRunId: response.run.runId }));
    return response;
  }, [syncClock]);
  const answerChallenge = useCallback(async (runId, body, key = requestKey()) => {
    const response = await api('/v1/challenge-runs/' + segment(runId) + '/answers', { method: 'POST', key, body });
    syncClock(response.serverTime);
    return response;
  }, [syncClock]);
  const completeChallenge = useCallback(async (runId, body, key = requestKey()) => {
    const response = await api('/v1/challenge-runs/' + segment(runId) + '/submit', { method: 'POST', key, body });
    ++request.current;
    if (response.gamification) adopt(response.gamification);
    else {
      pending.current = null;
      await refresh().catch(() => {});
    }
    return response;
  }, [adopt, refresh]);
  const value = useMemo(() => ({ state, forfeits, loading, error, refresh, serverNow, loadChallenge, startChallenge, answerChallenge, completeChallenge }),
    [state, forfeits, loading, error, refresh, serverNow, loadChallenge, startChallenge, answerChallenge, completeChallenge]);
  return <ChallengeContext.Provider value={value}>{children}</ChallengeContext.Provider>;
}

export function BeaconForfeitStatus({ className = '' }) {
  const { forfeits } = useBeaconChallenge();
  if (!Object.keys(forfeits).length) return null;
  return <div className={'beacon-forfeit-status ' + className}>
    {Object.entries(forfeits).map(([item, until]) => <p key={item}>{FORFEIT_LABELS[item]} returns at <time dateTime={new Date(until).toISOString()}>{new Date(until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>.</p>)}
  </div>;
}
