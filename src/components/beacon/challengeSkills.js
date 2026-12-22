export const challengeSectors = skills => [...new Set(skills.flatMap(skill => skill.sectors || []))].sort();
export function filterChallengeSkills(skills, query = '', sector = '') {
  const text = query.trim().toLowerCase();
  return skills.filter(skill => (!sector || (skill.sectors || []).includes(sector)) &&
    (!text || `${skill.id} ${skill.name} ${(skill.sectors || []).join(' ')}`.toLowerCase().includes(text)));
}
