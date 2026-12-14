// Sector check-in (before missions) and check-out reflection (after missions).
// There is no server endpoint for these yet, so responses are kept on this device per student and sector.
const key = (kind, userId, sectorId) => `scalaris:sector-${kind}:${userId}:${sectorId}`;

function read(kind, userId, sectorId) {
  if (!userId || !sectorId) return null;
  try {
    const value = JSON.parse(localStorage.getItem(key(kind, userId, sectorId)));
    return value && typeof value === 'object' ? value : null;
  } catch { return null; }
}

function write(kind, userId, sectorId, value) {
  if (!userId || !sectorId) return;
  try { localStorage.setItem(key(kind, userId, sectorId), JSON.stringify({ ...value, savedAt: new Date().toISOString() })); }
  catch { /* Keep the page usable when browser storage is unavailable. */ }
}

export const readSectorCheckIn = (userId, sectorId) => read('check-in', userId, sectorId);
export const saveSectorCheckIn = (userId, sectorId, value) => write('check-in', userId, sectorId, value);
export const readSectorReflection = (userId, sectorId) => read('reflection', userId, sectorId);
export const saveSectorReflection = (userId, sectorId, value) => write('reflection', userId, sectorId, value);
