export const FORFEIT_LABELS = { shoes: 'Shoes', antenna: 'Antenna glow', shirt: 'Shirt' };
export const emptyGamification = () => ({ totalXp: 0, missionXp: 0, challengeXp: 0, forfeits: {}, dailyRewards: {}, attempts: [], skillStats: {}, activeRunId: null, catalog: null });
export function activeForfeits(state, now = Date.now()) {
  return Object.fromEntries(Object.keys(FORFEIT_LABELS).filter(key => Number.isFinite(state.forfeits?.[key]) && state.forfeits[key] > now).map(key => [key, state.forfeits[key]]));
}
const cacheKey = userId => 'scalaris:user:' + userId + ':gamification-display:v1';
// Display cache only. Never import earlier browser-only demo XP.
export function readGamificationCache(userId) {
  if (!userId) return emptyGamification();
  try {
    const cached = JSON.parse(window.localStorage.getItem(cacheKey(userId)));
    if (!cached || !Number.isSafeInteger(cached.totalXp) || cached.totalXp < 0) return emptyGamification();
    const serverTime = Date.now() + (Number.isFinite(cached.serverOffset) ? cached.serverOffset : 0);
    return { ...emptyGamification(), totalXp: cached.totalXp, serverTime, forfeits: activeForfeits(cached, serverTime) };
  } catch { return emptyGamification(); }
}
export function saveGamificationCache(userId, snapshot) {
  if (!userId) return;
  try { window.localStorage.setItem(cacheKey(userId), JSON.stringify({ totalXp: snapshot.totalXp, forfeits: snapshot.forfeits, serverOffset: snapshot.serverTime - Date.now() })); }
  catch { /* Account persistence is unaffected when browser caching is unavailable. */ }
}
