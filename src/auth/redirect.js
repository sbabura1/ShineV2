const destinationKey = 'scalaris:sign-in-destination';
const studentPath = /^\/(?:nexus|identity|challenge-beacon|assessments\/pre|sectors\/[a-zA-Z0-9_-]+(?:\/missions\/[a-zA-Z0-9_-]+\/(?:beginning|intermediate|advanced))?)$/;
const facultyPath = /^\/faculty(?:\/[a-zA-Z0-9_/-]+)?$/;
const publicPaths = ['/', '/welcome', '/login'];
let pendingDestination = null;

export const isProtectedPath = path => typeof path === 'string' && (studentPath.test(path) || facultyPath.test(path));

export function rememberSignInDestination(path) {
  if (!isProtectedPath(path)) return;
  pendingDestination = path;
  // Only the internal route is retained, so an OAuth redirect can return to it.
  try { window.sessionStorage.setItem(destinationKey, path); } catch { /* Password sign-in can use memory. */ }
}

export function clearSignInDestination() {
  pendingDestination = null;
  try { window.sessionStorage.removeItem(destinationKey); } catch { /* Storage may be unavailable. */ }
}

export function consumeSignInDestination() {
  let path = pendingDestination;
  try { path = window.sessionStorage.getItem(destinationKey) || path; } catch { /* Use the in-memory route. */ }
  clearSignInDestination();
  return isProtectedPath(path) ? path : null;
}

export function accountDestination(role, current, pending = null) {
  const valid = role === 'faculty' ? path => facultyPath.test(path) : path => studentPath.test(path);
  if (valid(current)) return null;
  const next = publicPaths.includes(current) && typeof pending === 'string' && valid(pending)
    ? pending : role === 'faculty' ? '/faculty' : '/nexus';
  return next === current ? null : next;
}
