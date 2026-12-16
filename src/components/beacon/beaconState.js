export const BEACON_LABELS = {
  idle: 'Ready when you are',
  listen: 'Listening',
  think: 'Thinking',
  talk: 'Here to help',
  encourage: 'You can do it!',
  celebrate: 'Well done!',
};

export const CELEBRATION_DURATION = 3000;

// Use original correctness, never the running score after successful retries.
export function firstAttemptBeaconState(result = {}) {
  const items = result.questionResults;
  if (Array.isArray(items) && items.length && items.every(item => typeof item.correct === 'boolean')) {
    return items.filter(item => item.correct).length / items.length >= 0.6 ? 'celebrate' : 'encourage';
  }
  const attempt = result.firstAttempt || result;
  if (Number.isFinite(attempt.score) && Number.isFinite(attempt.maximumScore) && attempt.maximumScore > 0) {
    return attempt.score / attempt.maximumScore >= 0.6 ? 'celebrate' : 'encourage';
  }
  return 'idle';
}
