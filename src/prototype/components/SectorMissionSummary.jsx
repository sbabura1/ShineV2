import { useEffect, useState } from 'react';
import { getSectorSkills } from '../../api/skills';
import AnimatedBeacon from '../../components/beacon/AnimatedBeacon';

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const percentage = value => value === null || value === undefined ? '—' : `${number.format(value)}%`;

function SkillScore({ metric, sectorsAssessed }) {
  return <span className="sx-skill-score">
    <span>{metric.percentage === null ? 'Not yet assessed' : percentage(metric.percentage)}</span>
    {metric.maximumScore > 0 && <small>{metric.score} / {metric.maximumScore} scored {metric.maximumScore === 1 ? 'question' : 'questions'}
      {sectorsAssessed !== undefined && <> · {sectorsAssessed} {sectorsAssessed === 1 ? 'sector' : 'sectors'}</>}
    </small>}
  </span>;
}

export default function SectorMissionSummary({ sector, progress, identity, accessKey }) {
  const [state, setState] = useState({ sectorId: sector.id, data: null, error: null, loading: true });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    let controller;
    const load = async () => {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      setState({ sectorId: sector.id, data: null, error: null, loading: true });
      try {
        const data = await getSectorSkills(sector.id, request.signal);
        if (active && !request.signal.aborted) setState({ sectorId: sector.id, data, error: null, loading: false });
      } catch (error) {
        if (active && !request.signal.aborted) setState({ sectorId: sector.id, data: null, error, loading: false });
      }
    };
    const refresh = () => { if (!document.hidden) load(); };
    load();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      controller?.abort();
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [sector.id, progress, accessKey, retry]);

  const { data, error, loading } = state.sectorId === sector.id ? state : { data: null, error: null, loading: true };
  const total = sector.missions.length;
  const done = sector.missions.filter(mission => progress.missions.some(item =>
    item.sectorId === sector.id && item.missionId === mission.id && item.completed)).length;
  const comparisonGroups = data?.groups.map(group => ({ ...group, skills: group.skills.filter(skill => skill.comparable) }))
    .filter(group => group.skills.length > 0) || [];

  return <section className="sx-panel sx-summary" aria-labelledby="sx-summary-title" aria-busy={loading}>
    <div className="sx-summary-title-row"><h2 id="sx-summary-title">Mission Summary</h2></div>
    <p className="sx-summary-intro">See your progress across all {total === 3 ? 'three' : total} {sector.name} missions and compare skills across sectors.</p>
    <div className="sx-beacon-note">
      <AnimatedBeacon identity={identity} className="sx-note-beacon" state="celebrate" celebrationKey={`${sector.id}:complete`} restingState="idle" />
      <div><strong>Beacon</strong><p>You completed every {sector.name} mission. Try these skills in a new setting.</p></div>
    </div>
    <div className="sx-summary-cards">
      <div className="sx-summary-stat"><strong>{done} / {total}</strong><span>Missions completed</span></div>
      <div className="sx-summary-stat"><strong>{percentage(data?.overall.percentage)}</strong><span>Overall skill score</span></div>
      <div className="sx-summary-stat"><strong>{data ? `${data.skillsAssessed} / ${data.skillsAvailable}` : '—'}</strong><span>Skills assessed</span></div>
    </div>
    <div className="sx-summary-bar" role="progressbar" aria-label="Missions completed" aria-valuemin="0" aria-valuemax={total} aria-valuenow={done}><span style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
    <p className="sx-summary-small">{done} of {total} missions completed.</p>
    {loading && <p className="sx-summary-small" role="status">Loading skill scores…</p>}
    {error && <div className="sx-summary-error" role="alert">
      <p>{error.status === 401 ? 'Your session has expired. Sign in again to load your skill scores.' : 'We couldn’t load your skill scores. Try again.'}</p>
      <button type="button" className="sx-btn" onClick={() => setRetry(value => value + 1)}>Retry skill scores</button>
    </div>}
    {data && <>
      <p className="sx-summary-small">{data.overall.maximumScore > 0
        ? `${data.overall.score} / ${data.overall.maximumScore} scored questions in ${sector.name}. Scores include successful retries from your latest finalized run at each mission difficulty.`
        : 'Finish a mission review to see your skill scores. A skill without a scored result is shown as “Not yet assessed”.'}</p>
      {data.unsupportedFinalizedRuns > 0 && <p className="sx-summary-small" role="status">Some older mission results do not include skill-level scores and are not counted here.</p>}
      {data.groups.length > 0 ? <details>
        <summary>{sector.name} skill performance</summary>
        <p className="sx-compare-caption">Your finalized results across this sector’s missions. A score of 0% is different from a skill that has not yet been assessed.</p>
        {data.groups.map(group => <div key={group.id}>
          <h3 className="sx-skill-group">{group.title}</h3>
          {group.skills.map(skill => <div className="sx-skill-line" key={skill.id}>
            <span>{skill.name}</span><SkillScore metric={skill.performance} />
          </div>)}
        </div>)}
      </details> : <p className="sx-summary-small">No skill definitions are available for this sector yet.</p>}
      <details>
        <summary>Compare skills across sectors</summary>
        <p className="sx-compare-caption">The same skills in other accessible sectors, excluding {sector.name}. Combined scores use scored questions only; unattempted sectors do not count. Select a skill for its sector breakdown.</p>
        {comparisonGroups.length > 0 ? comparisonGroups.map(group => <div key={group.id}>
          <h3 className="sx-skill-group">{group.title}</h3>
          {group.skills.map(skill => <details className="sx-cross-skill" key={skill.id}>
            <summary><span>{skill.name}</span><SkillScore metric={skill.comparison} sectorsAssessed={skill.comparison.sectorsAssessed} /></summary>
            <div className="sx-cross-results">{skill.comparison.sectors.map(other => <div key={other.sectorId}>
              <span>{other.sectorName}</span><SkillScore metric={other} />
            </div>)}</div>
          </details>)}
        </div>) : <p className="sx-summary-small">No matching skills are available in other accessible sectors yet.</p>}
      </details>
    </>}
  </section>;
}
