import { useState } from 'react';
import SectorIcon from './SectorIcon';
import './sector-hub.css';

const DEFAULT_TIPS = [
  'Check what each number represents before comparing results.',
  'Look at both the numerator and denominator when comparing rates.',
  'Remember: a relationship in the data does not necessarily show cause and effect.',
];

const capitalise = text => text.charAt(0).toUpperCase() + text.slice(1);

function trackLabel(saved) {
  if (saved?.status === 'COMPLETED') return 'Completed';
  if (saved?.status === 'PENDING_REVIEW') return 'Awaiting review';
  if (saved?.activeRunId) return 'Saved work';
  return 'Not started';
}

function Box({ icon, title, tag, children }) {
  return <div className="sx-box">
    <div className="sx-box-head"><span className="sx-icon" aria-hidden="true">{icon}</span><h3>{title}</h3><span className="sx-tag">{tag}</span></div>
    {children}
  </div>;
}

function Items({ entries, kind }) {
  return <div className="sx-items">{entries.map(entry => entry.url
    ? <a key={entry.title} className="sx-item sx-item-link" href={entry.url} target="_blank" rel="noreferrer"><span className="sx-pending">OPEN ↗</span><b>{entry.title}</b>{entry.description && <p>{entry.description}</p>}</a>
    : <div key={entry.title} className="sx-item"><span className="sx-pending">{kind} PLACEHOLDER</span><b>{entry.title}</b><p>{entry.description}</p></div>)}</div>;
}

function Exploration({ sector }) {
  const exploration = sector.exploration || {};
  const topic = (sector.label || sector.name).toLowerCase();
  const firstSkill = sector.sourceSkillGroups?.[0]?.items?.[0];
  const links = exploration.links?.length ? exploration.links : [
    { title: `Understanding ${topic} data`, description: 'Space for a selected website or article.' },
    { title: firstSkill ? capitalise(firstSkill) : 'Key concepts', description: 'Space for a concept overview or practice site.' },
  ];
  const resources = exploration.resources?.length ? exploration.resources : [
    { title: 'Quantitative reasoning guide', description: 'Space for a reference sheet, glossary, or downloadable guide.' },
    { title: 'Practice activities', description: 'Space for exercises and additional learning support.' },
  ];
  const tips = exploration.tips?.length ? exploration.tips : DEFAULT_TIPS;
  return <section aria-labelledby="sx-explore">
    <h2 className="sx-section-title" id="sx-explore">Exploration</h2>
    <p className="sx-intro">Explore the concepts and resources before you begin a mission.</p>
    <Box icon="▶" title="Instructional video" tag="VIDEO">
      {exploration.videoUrl
        ? <div className="sx-video sx-video-embed"><iframe src={exploration.videoUrl} title={`${sector.name} instructional video`} allowFullScreen /></div>
        : <div className="sx-video"><span className="sx-play" aria-hidden="true">▶</span><strong>Explore {topic} data</strong><small>Video placeholder</small></div>}
      <p className="sx-note">A sector introduction or instructional video can be added here.</p>
    </Box>
    <Box icon="↗" title="Web links" tag="EXPLORE"><Items entries={links} kind="LINK" /></Box>
    <Box icon="✦" title="Tips and hints" tag="QUICK HELP">{tips.map(tip => <div className="sx-hint" key={tip}>{tip}</div>)}</Box>
    <Box icon="▤" title="Resources" tag="TOOLKIT"><Items entries={resources} kind="RESOURCE" /></Box>
  </section>;
}

function MissionSummary({ sector, sectors, progress }) {
  const total = sector.missions.length;
  const done = sector.missions.filter(mission => progress.missions.find(item => item.sectorId === sector.id && item.missionId === mission.id)?.completed).length;
  const groups = sector.sourceSkillGroups || [];
  const compareSectors = [sector, ...sectors.filter(item => item.enabled && item.id !== sector.id)];
  return <section className="sx-box sx-summary" aria-labelledby="sx-summary-title">
    <div className="sx-summary-title-row"><div><div className="sx-eyebrow">Your learning across missions</div><h2 id="sx-summary-title">Mission Summary</h2></div><span className="sx-small-badge">EXAMPLE VIEW</span></div>
    <p className="sx-summary-intro">See your progress across all {total === 3 ? 'three' : total} {sector.name} missions and compare skills across sectors.</p>
    <div className="sx-summary-cards">
      <div className="sx-summary-stat"><strong>{done} / {total}</strong><span>Missions completed</span></div>
      <div className="sx-summary-stat"><strong>—</strong><span>Overall skill score</span></div>
      <div className="sx-summary-stat"><strong>—</strong><span>Skills assessed</span></div>
    </div>
    <div className="sx-summary-bar" role="progressbar" aria-label="Missions completed" aria-valuemin="0" aria-valuemax={total} aria-valuenow={done}><span style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
    <p className="sx-summary-small">{done} of {total} missions completed. Skill scores will appear when assessment data is connected.</p>
    {groups.length > 0 && <details open><summary>{sector.name} skill performance</summary>
      <p className="sx-compare-caption">Performance across all {total === 3 ? 'three' : total} missions. A dash means no score is available; it does not mean zero.</p>
      {groups.map(group => <div key={group.id}><div className="sx-skill-group">{group.title}</div>{group.items.map(item => <div className="sx-skill-line" key={item}><span>{capitalise(item)}</span><span>Not yet available</span></div>)}</div>)}
    </details>}
    {groups.length > 0 && <details open><summary>Compare skills across sectors</summary>
      <p className="sx-compare-caption">Review each skill using results from every sector where it has been assessed. Select a skill to see its sector-by-sector results.</p>
      {groups.map(group => <div key={group.id}><div className="sx-skill-group">{group.title}</div>{group.items.map(item => <details className="sx-cross-skill" key={item}>
        <summary><span>{capitalise(item)}</span><span className="sx-cross-value">Not yet available</span></summary>
        <div className="sx-cross-results">{compareSectors.map(other => <div key={other.id}><span>{other.name}</span><span>—</span></div>)}</div>
      </details>)}</div>)}
      <p className="sx-summary-small">— No assessment data available. Sector and skill alignment will be supplied by Scalaris. The list illustrates the {sector.name} skills; additional skills and sectors can appear as data becomes available.</p>
    </details>}
  </section>;
}

export default function SectorHub({ sector, sectors = [], progress, onBack, onMission }) {
  const [levels, setLevels] = useState({});
  const complete = progress.sectors.find(item => item.sectorId === sector.id)?.completed;
  return <main className="page sx-page"><div className="sx-wrap">
    <button type="button" className="sx-back" onClick={onBack}>← Back to Nexus</button>
    <section className="sx-hero">
      <div className="sx-hero-icon" aria-hidden="true"><SectorIcon sectorId={sector.id} size={25} /></div>
      <div className="sx-eyebrow">{sector.name} Sector</div>
      <h1>{sector.label}</h1>
      <div className="sx-sub">{sector.workforceConnection || sector.label}</div>
      {complete && <div className="sx-complete"><strong>Sector completed</strong><p>All missions are complete. More sectors are coming soon.</p><button type="button" className="sx-btn" onClick={onBack}>Back to the Nexus</button></div>}
      {sector.sourceSkillGroups?.length > 0 && <div className="sx-skills">{sector.sourceSkillGroups.map(group => <div key={group.id}><h3>{group.title}</h3><ul>{group.items.map(item => <li key={item}>{item}</li>)}</ul></div>)}</div>}
    </section>
    <div className="sx-columns">
      <Exploration sector={sector} />
      <section aria-labelledby="sx-missions">
        <h2 className="sx-section-title" id="sx-missions">{sector.name} Missions</h2>
        <p className="sx-intro">Every difficulty keeps its own saved work. Completing any one difficulty completes the mission.</p>
        {sector.missions.map((mission, index) => {
          const difficulty = levels[mission.id] || sector.difficultyLevels[0].id;
          const track = progress.difficultyStates.find(item => item.sectorId === sector.id && item.missionId === mission.id && item.difficulty === difficulty);
          const summary = progress.missions.find(item => item.sectorId === sector.id && item.missionId === mission.id);
          const draft = track && ['IN_PROGRESS', 'CHANGES_REQUESTED'].includes(track.status);
          const submitted = track && ['COMPLETED', 'PENDING_REVIEW'].includes(track.status);
          return <article className="sx-mission" key={mission.id}>
            <div className="sx-mission-header"><span className="sx-eyebrow">Mission {index + 1}</span><span className="sx-status">{summary?.completed ? 'Completed' : 'Available'}</span></div>
            <h3>{mission.title}</h3>
            <label htmlFor={`difficulty-${mission.id}`}>Difficulty</label>
            <select id={`difficulty-${mission.id}`} value={difficulty} onChange={event => setLevels(current => ({ ...current, [mission.id]: event.target.value }))}>{sector.difficultyLevels.map(level => <option key={level.id} value={level.id}>{level.label}</option>)}</select>
            <div className="sx-progress">{sector.difficultyLevels.map(level => {
              const saved = progress.difficultyStates.find(item => item.sectorId === sector.id && item.missionId === mission.id && item.difficulty === level.id);
              return <div className="sx-row" key={level.id}><span>{level.label}</span><span>{trackLabel(saved)}</span></div>;
            })}</div>
            <div className="sx-buttons">
              <button type="button" className="sx-btn primary" onClick={() => onMission(mission.id, difficulty, submitted ? { existingRunId: track.activeRunId } : {})}>{draft ? 'Continue mission' : submitted ? 'View submission' : 'Start mission'}</button>
              {track?.activeRunId && <button type="button" className="sx-btn" onClick={() => onMission(mission.id, difficulty, { restart: true, previousRunId: track.activeRunId })}>Start again</button>}
            </div>
          </article>;
        })}
        <MissionSummary sector={sector} sectors={sectors} progress={progress} />
      </section>
    </div>
  </div></main>;
}
