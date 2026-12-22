const positive = new Set(['Proud', 'Happy', 'Excited']);
const challenging = new Set(['Confused', 'Frustrated', 'Worried', 'Bored']);
const shared = new Set([...positive, ...challenging, 'Neutral']);

// Descriptive reflection only. No numeric mood values or inferred learning outcomes.
export function moodReflection(before, after) {
  if (!shared.has(before) || !shared.has(after)) return null;
  const pair = before === after
    ? `You chose ${before.toLowerCase()} at both check-in and check-out.`
    : `You checked in feeling ${before.toLowerCase()} and finished feeling ${after.toLowerCase()}.`;
  if (positive.has(after)) {
    return { before, after,
      title: positive.has(before) ? 'A positive start and finish' : 'A brighter finish',
      description: `${pair} Take a moment to reflect on what stood out to you along the way.` };
  }
  if (challenging.has(after)) {
    return { before, after, title: 'Your experience matters',
      description: `${pair} You can share more about your experience with your teacher if you would like.` };
  }
  return { before, after,
    title: before === after ? 'A neutral start and finish' : 'A moment to reflect',
    description: `${pair} Take a moment to notice how the experience felt for you.` };
}
