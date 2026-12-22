// Sector check-in (before missions) and check-out reflection (after missions), saved on the server
// per student and sector (backend scalaris/reflections.py).
import { api, ApiError, requestKey, segment } from '../../api/client';

const path = sectorId => `/v1/me/sectors/${segment(sectorId)}/reflections`;
const save = (sectorId, kind, body) => api(`${path(sectorId)}/${kind}`, { method: 'POST', key: requestKey(), body });

export const saveSectorCheckIn = (sectorId, mood) => save(sectorId, 'check-in', { mood }).then(response => response.checkIn);
export const saveSectorReflection = (sectorId, value) => save(sectorId, 'check-out',
  value.skipped ? { skipped: true } : { skipped: false, mood: value.mood ?? null, answers: value.answers || {}, feedback: value.feedback || '' })
  .then(response => response.checkOut);

// Before the server stored these, answers were kept in this browser. Move any such answer up once, then forget it.
const legacyKey = (kind, userId, sectorId) => `scalaris:sector-${kind}:${userId}:${sectorId}`;
function readLegacy(kind, userId, sectorId) {
  try {
    const value = JSON.parse(localStorage.getItem(legacyKey(kind, userId, sectorId)));
    return value && typeof value === 'object' ? value : null;
  } catch { return null; }
}
function forgetLegacy(kind, userId, sectorId) {
  try { localStorage.removeItem(legacyKey(kind, userId, sectorId)); } catch { /* Storage unavailable: nothing to forget. */ }
}
async function moveLegacy(kind, userId, sectorId, upload) {
  const local = readLegacy(kind, userId, sectorId);
  if (!local) return null;
  try {
    const saved = await upload(local);
    forgetLegacy(kind, userId, sectorId);
    return saved;
  } catch (failure) {
    // The server rejected the old answer (for example an outdated format): drop it rather than retry forever.
    if (failure instanceof ApiError && failure.status === 400) forgetLegacy(kind, userId, sectorId);
    return null;
  }
}

// Returns { checkIn, checkOut }, each null when nothing is saved for this sector.
export async function loadSectorReflections(userId, sectorId) {
  const saved = await api(path(sectorId));
  let { checkIn, checkOut } = saved;
  if (saved.resetAt) {
    forgetLegacy('check-in', userId, sectorId);
    forgetLegacy('reflection', userId, sectorId);
    return { checkIn, checkOut };
  }
  if (checkIn) forgetLegacy('check-in', userId, sectorId);
  else checkIn = await moveLegacy('check-in', userId, sectorId, local => saveSectorCheckIn(sectorId, local.mood));
  if (checkOut) forgetLegacy('reflection', userId, sectorId);
  else checkOut = await moveLegacy('reflection', userId, sectorId, local => saveSectorReflection(sectorId, local));
  return { checkIn, checkOut };
}
