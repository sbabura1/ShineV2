import { useState } from 'react';
import { Video, ExternalLink, Lightbulb, BookOpen, Play } from 'lucide-react';
import SectorIcon from './SectorIcon';
import './sector-hub.css';

const DEFAULT_TIPS = [
  'Check what each number represents before comparing results.',
  'Look at both the numerator and denominator when comparing rates.',
  'Remember: a relationship in the data does not necessarily show cause and effect.',
];

function trackLabel(saved) {
  if (saved?.status === 'COMPLETED') return 'Completed';
  if (saved?.status === 'PENDING_REVIEW') return 'Awaiting review';
  if (saved?.activeRunId) return 'Saved work';
  return 'Not started';
}

function ExploreBox({ icon: Icon, title, tag, children }) {
  return <section className="sx-box">
    <header className="sx-box-head"><span className="sx-box-icon" aria-hidden="true"><Icon size={17} /></span><h3>{title}</h3><span className="sx-tag">{tag}</span></header>
    {children}
  </section>;
}

function PlaceholderItem({ title, copy, kind }) {
  return <div className="sx-item"><div><b>{title}</b><p>{copy}</p></div><span className="sx-pending">{kind} placeholder</span></div>;
}

function Exploration({ sector }) {
  const exploration = sector.exploration || {};
  const firstSkill = sector.sourceSkillGroups?.[0]?.items?.[0];
  const topic = sector.label ? sector.label.toLowerCase() : sector.name;
  const links = exploration.links?.length ? exploration.links : [
    { title: `Understanding ${topic} data`, description: 'Space for a selected website or article.' },
    { title: firstSkill ? firstSkill.charAt(0).toUpperCase() + firstSkill.slice(1) : 'Key concepts', description: 'Space for a concept overview or practice site.' },
  ];
  const resources = exploration.resources?.length ? exploration.resources : [
    { title: 'Quantitative reasoning guide', description: 'Space for a reference sheet, glossary, or downloadable guide.' },
    { title: 'Practice activities', description: 'Space for exercises and additional learning support.' },
  ];
  const tips = exploration.tips?.length ? exploration.tips : DEFAULT_TIPS;
  return <section className="sx-column" aria-labelledby="sx-explore-title">
    <header className="sx-column-head"><h2 id="sx-explore-title">Exploration</h2><p>Explore the concepts and resources before you begin a mission.</p></header>
    <ExploreBox icon={Video} title="Instructional video" tag="Video">
      {exploration.videoUrl
        ? <div className="sx-video"><iframe src={exploration.videoUrl} title={`${sector.name} instructional video`} allowFullScreen /></div>
        : <div className="sx-video sx-video-empty"><span className="sx-play" aria-hidden="true"><Play size={20} /></span><strong>Explore {topic}</strong><small>Video coming soon</small></div>}
      <p className="sx-note">A sector introduction or instructional video will appear here.</p>
    </ExploreBox>
    <ExploreBox icon={ExternalLink} title="Web links" tag="Explore">
      <div className="sx-items">{links.map(link => link.url
        ? <a key={link.title} className="sx-item sx-item-link" href={link.url} target="_blank" rel="noreferrer"><div><b>{link.title}</b>{link.description && <p>{link.description}</p>}</div><ExternalLink size={14} aria-hidden="true" /></a>
        : <PlaceholderItem key={link.title} title={link.title} copy={link.description} kind="Link" />)}</div>
    </ExploreBox>
    <ExploreBox icon={Lightbulb} title="Tips and hints" tag="Quick help">
      <ul className="sx-hints">{tips.map(tip => <li key={tip}>{tip}</li>)}</ul>
    </ExploreBox>
    <ExploreBox icon={BookOpen} title="Resources" tag="Toolkit">
      <div className="sx-items">{resources.map(resource => resource.url
        ? <a key={resource.title} className="sx-item sx-item-link" href={resource.url} target="_blank" rel="noreferrer"><div><b>{resource.title}</b>{resource.description && <p>{resource.description}</p>}</div><ExternalLink size={14} aria-hidden="true" /></a>
        : <PlaceholderItem key={resource.title} title={resource.title} copy={resource.description} kind="Resource" />)}</div>
    </ExploreBox>
  </section>;
}

function MissionSummary({ sector, sectors, progress }) {
  const total = sector.missions.length;
  const done = sector.missions.filter(mission => progress.missions.find(item => item.sectorId === sector.id && item.missionId === mission.id)?.completed).length;
  const percent = total ? (done / total) * 100 : 0;
  const groups = sector.sourceSkillGroups || [];
  const compareSectors = [sector, ...sectors.filter(item => item.enabled && item.id !== sector.id)];
  return <section className="sx-box sx-summary" aria-labelledby="sx-summary-title">
    <div className="sx-eyebrow">Your learning across missions</div>
    <h2 id="sx-summary-title">Mission Summary</h2>
    <p className="sx-summary-intro">See your progress across all {total} {sector.name} missions and compare skills across sectors.</p>
    <div className="sx-stats">
      <div className="sx-stat"><strong>{done} / {total}</strong><span>Missions completed</span></div>
      <div className="sx-stat"><strong>—</strong><span>Overall skill score</span></div>
      <div className="sx-stat"><strong>—</strong><span>Skills assessed</span></div>
    </div>
    <div className="sx-bar" role="progressbar" aria-label="Missions completed" aria-valuemin="0" aria-valuemax={total} aria-valuenow={done}><span style={{ width: `${percent}%` }} /></div>
    <p className="sx-small">{done} of {total} missions completed. Skill scores will appear when assessment data is connected.</p>
    {groups.length > 0 && <details className="sx-disclosure" open>
      <summary>{sector.name} skill performance</summary>
      <p className="sx-caption">Performance across all {total} missions. A dash means no score is available; it does not mean zero.</p>
      {groups.map(group => <div key={group.id}><div className="sx-skill-group">{group.title}</div>{group.items.map(item => <div className="sx-skill-line" key={item}><span>{item.charAt(0).toUpperCase() + item.slice(1)}</span><span>Not yet available</span></div>)}</div>)}
    </details>}
    {groups.length > 0 && <details className="sx-disclosure" open>
      <summary>Compare skills across sectors</summary>
      <p className="sx-caption">Review each skill using results from every sector where it has been assessed. Select a skill to see its sector-by-sector results.</p>
      {groups.map(group => <div key={group.id}><div className="sx-skill-group">{group.title}</div>{group.items.map(item => <details className="sx-cross" key={item}>
        <summary><span>{item.charAt(0).toUpperCase() + item.slice(1)}</span><span className="sx-cross-value">Not yet available</span></summary>
        <div className="sx-cross-results">{compareSectors.map(item2 => <div key={item2.id}><span>{item2.name}</span><span>—</span></div>)}</div>
      </details>)}</div>)}
      <p className="sx-small">— No assessment data available yet. Additional skills and sectors will appear as data becomes available.</p>
    </details>}
  </section>;
}

export default function SectorHub({ sector, sectors = [], progress, onBack, onMission }) {
  const [levels, setLevels] = useState({});
  const complete = progress.sectors.find(item => item.sectorId === sector.id)?.completed;
  return <main className="page sx-page">
    <button type="button" className="btn secondary sx-back" onClick={onBack}>← Back to Nexus</button>
    <section className="sx-hero">
      <span className="sx-hero-icon"><SectorIcon sectorId={sector.id} size={26} /></span>
      <div className="sx-eyebrow">{sector.name} Sector</div>
      <h1>{sector.label}</h1>
      {sector.workforceConnection && <p className="sx-sub">{sector.workforceConnection}</p>}
      {complete && <div className="callout sx-complete"><strong>Sector completed</strong><p>All missions are complete. More sectors are coming soon.</p><button type="button" className="btn" onClick={onBack}>Back to the Nexus</button></div>}
      {sector.sourceSkillGroups?.length > 0 && <div className="sx-skills">{sector.sourceSkillGroups.map(group => <section key={group.id}><h3>{group.title}</h3><ul>{group.items.map(item => <li key={item}>{item}</li>)}</ul></section>)}</div>}
    </section>
    <div className="sx-columns">
      <Exploration sector={sector} />
      <section className="sx-column" aria-labelledby="sx-missions-title">
        <header className="sx-column-head"><h2 id="sx-missions-title">{sector.name} Missions</h2><p>Every difficulty keeps its own saved work. Completing any one difficulty completes the mission.</p></header>
        {sector.missions.map((mission, index) => {
          const difficulty = levels[mission.id] || sector.difficultyLevels[0].id;
          const track = progress.difficultyStates.find(item => item.sectorId === sector.id && item.missionId === mission.id && item.difficulty === difficulty);
          const summary = progress.missions.find(item => item.sectorId === sector.id && item.missionId === mission.id);
          const draft = track && ['IN_PROGRESS', 'CHANGES_REQUESTED'].includes(track.status);
          const submitted = track && ['COMPLETED', 'PENDING_REVIEW'].includes(track.status);
          return <article className="sx-mission" key={mission.id}>
            <div className="sx-mission-head"><span className="sx-eyebrow">Mission {index + 1}</span><span className={`sx-status${summary?.completed ? ' done' : ''}`}>{summary?.completed ? 'Completed' : 'Available'}</span></div>
            <h3>{mission.title}</h3>
            <label htmlFor={`difficulty-${mission.id}`}>Difficulty</label>
            <select id={`difficulty-${mission.id}`} value={difficulty} onChange={event => setLevels(current => ({ ...current, [mission.id]: event.target.value }))}>{sector.difficultyLevels.map(level => <option key={level.id} value={level.id}>{level.label}</option>)}</select>
            <ul className="sx-progress">{sector.difficultyLevels.map(level => {
              const saved = progress.difficultyStates.find(item => item.sectorId === sector.id && item.missionId === mission.id && item.difficulty === level.id);
              return <li key={level.id} className={level.id === difficulty ? 'current' : undefined}><span>{level.label}</span><span>{trackLabel(saved)}</span></li>;
            })}</ul>
            <div className="sx-buttons">
              <button type="button" className="btn" onClick={() => onMission(mission.id, difficulty, submitted ? { existingRunId: track.activeRunId } : {})}>{draft ? 'Continue mission' : submitted ? 'View submission' : 'Start mission'}</button>
              {track?.activeRunId && <button type="button" className="btn secondary" onClick={() => onMission(mission.id, difficulty, { restart: true, previousRunId: track.activeRunId })}>Start again</button>}
            </div>
          </article>;
        })}
        <MissionSummary sector={sector} sectors={sectors} progress={progress} />
      </section>
    </div>
  </main>;
}
