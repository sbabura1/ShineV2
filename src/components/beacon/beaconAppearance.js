import { BEACON_DEFAULT } from '../../prototype/characterOptions.js';

export function resolveBeaconDesign(values) {
  const design = { ...BEACON_DEFAULT };
  for (const key of ['faceColor', 'coat', 'bulbColor', 'sneakers']) {
    if (/^#[\da-f]{6}$/i.test(values?.[key])) design[key] = values[key];
  }
  if (['Original', 'Soft glow', 'Bright glow'].includes(values?.bulb)) design.bulb = values.bulb;
  return design;
}

// A small, account-scoped appearance cache lets the returning user's loader match
// while /me is loading. The saved server profile remains the source of truth.
const cacheKey = userId => `scalaris:user:${userId}:beacon-appearance`;
export function readBeaconAppearance(userId) {
  if (!userId) return undefined;
  try {
    const value = JSON.parse(window.localStorage.getItem(cacheKey(userId)));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
    return { beaconDesign: resolveBeaconDesign(value) };
  } catch { return undefined; }
}

export function cacheBeaconAppearance(userId, profile) {
  if (!userId) return;
  try { window.localStorage.setItem(cacheKey(userId), JSON.stringify(resolveBeaconDesign(profile?.beaconDesign))); }
  catch { /* Appearance still comes from the profile when storage is unavailable. */ }
}
