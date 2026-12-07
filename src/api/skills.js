import { api, segment } from './client';

const isCount = value => Number.isInteger(value) && value >= 0;
const isMetric = value => value && isCount(value.score) && isCount(value.maximumScore)
  && value.score <= value.maximumScore
  && (value.maximumScore === 0 ? value.percentage === null
    : Number.isFinite(value.percentage) && value.percentage >= 0 && value.percentage <= 100);

export async function getSectorSkills(sectorId, signal) {
  const result = await api(`/v1/me/skills?sectorId=${segment(sectorId)}`, { signal });
  const valid = result?.sectorId === sectorId && isMetric(result.overall)
    && isCount(result.skillsAssessed) && isCount(result.skillsAvailable)
    && result.skillsAssessed <= result.skillsAvailable && Array.isArray(result.groups)
    && result.groups.every(group => typeof group.id === 'string' && typeof group.title === 'string'
      && Array.isArray(group.skills) && group.skills.every(skill => typeof skill.id === 'string'
        && typeof skill.name === 'string' && isMetric(skill.performance)
        && typeof skill.comparable === 'boolean' && (skill.comparable
          ? isMetric(skill.comparison) && isCount(skill.comparison.sectorsAssessed)
            && Array.isArray(skill.comparison.sectors) && skill.comparison.sectors.every(sector =>
              typeof sector.sectorId === 'string' && sector.sectorId !== sectorId
              && typeof sector.sectorName === 'string' && isMetric(sector))
          : skill.comparison === null)));
  if (!valid) throw new Error('The skill summary response is incomplete.');
  return result;
}
