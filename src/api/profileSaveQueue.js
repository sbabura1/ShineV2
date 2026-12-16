import { resolveBeaconDesign } from '../components/beacon/beaconAppearance.js';

export const sameBeaconDesign = (left, right) => JSON.stringify(resolveBeaconDesign(left)) === JSON.stringify(resolveBeaconDesign(right));

export function confirmProfileSave(saved, patch, expectedVersion) {
  if (!saved || !Number.isInteger(saved.rev) || saved.rev <= expectedVersion
    || ('beaconDesign' in patch && (!saved.beaconDesign || !sameBeaconDesign(saved.beaconDesign, patch.beaconDesign)))) {
    const error = new Error('Your appearance changes were not confirmed by the service. Please try saving again.');
    if (saved && Number.isInteger(saved.rev) && saved.rev > expectedVersion) error.currentProfile = saved;
    throw error;
  }
  return saved;
}

// Serialize profile writes so rapid color changes and the full-profile Save button
// share the latest server revision. Only the most recent queued Beacon choice is sent.
export function createProfileSaveQueue(initialProfile, save, onState = () => {}) {
  let profile = initialProfile;
  let pendingBeacon = null;
  let active = null;
  const report = (status, error = null) => onState({ status, error });
  const persist = (patch, restoreBeacon) => {
    report('saving');
    const operation = Promise.resolve().then(() => save(patch, profile.rev)).then(saved => {
      profile = confirmProfileSave(saved, patch, profile.rev);
      report(pendingBeacon ? 'unsaved' : 'saved');
      return profile;
    }).catch(error => {
      if (error.currentProfile?.rev > profile.rev) profile = error.currentProfile;
      if (restoreBeacon && !pendingBeacon) pendingBeacon = restoreBeacon;
      report('error', error);
      throw error;
    }).finally(() => { if (active === operation) active = null; });
    active = operation;
    return operation;
  };
  const flushBeacon = async () => {
    if (active) { await active; return flushBeacon(); }
    if (!pendingBeacon) return profile;
    const design = pendingBeacon;
    pendingBeacon = null;
    await persist({ beacon: 'custom', beaconDesign: design }, design);
    return flushBeacon();
  };
  return {
    queueBeacon(design) { pendingBeacon = resolveBeaconDesign(design); report('unsaved'); },
    flushBeacon,
    async saveIdentity(patch) {
      await flushBeacon();
      await persist(patch, patch.beaconDesign);
      return flushBeacon();
    },
    hasPending: () => Boolean(pendingBeacon || active),
  };
}
