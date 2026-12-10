import { useEffect, useRef, useState } from 'react';
import SectorMissionSummary from './SectorMissionSummary';
import { SectorCheckOutReflection, SectorEntryCheckIn } from './SectorReflection';
import { IdentityBeacon } from './CharacterBuilderGenerated';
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

function Introduction({ sector }) {
  const video = sector.exploration?.videoUrl;
  const groups = sector.sourceSkillGroups || [];
  return <section className="sx-panel" aria-labelledby="sx-title">
    <div className="sx-eyebrow">Sector &nbsp;/&nbsp; {sector.label}</div>
    <h1 id="sx-title">{sector.name}</h1>
    <p className="sx-muted sx-lede">{sector.workforceConnection || sector.description || sector.label}</p>
    <div className="sx-split">
      <div>
        <h2>Quantitative Reasoning Skills</h2>
        {groups.length > 0 ? groups.map(group => <div className="sx-skill-group-block" key={group.id}>
          {groups.length > 1 && <h3>{group.title}</h3>}
          <ul className="sx-chips">{group.items.map(item => <li key={item}>{capitalise(item)}</li>)}</ul>
        </div>) : <p className="sx-muted">Skills for this sector will appear here.</p>}
      </div>
      <div>
        <h2>Sector Introduction</h2>
        {video
          ? <div className="sx-video sx-video-embed"><iframe src={video} title={`${sector.name} introduction video`} allowFullScreen /></div>
          : <div className="sx-video"><span>▶ &nbsp; {sector.name} introduction video<br /><small>Video not yet connected</small></span></div>}
      </div>
    </div>
  </section>;
}

function Resource({ entry }) {
  return entry.url
    ? <a className="sx-resource" href={entry.url} target="_blank" rel="noreferrer"><b>{entry.title} ↗</b>{entry.description && <small>{entry.description}</small>}</a>
    : <div className="sx-resource"><b>{entry.title}</b>{entry.description && <small>{entry.description}</small>}</div>;
}

const normalise = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// focus: a Beacon check-in asked to revisit a skill; open its row and bring Exploration into view.
function Exploration({ sector, focus }) {
  const exploration = sector.exploration || {};
  const skills = (sector.sourceSkillGroups || []).flatMap(group => group.items);
  const tips = exploration.tips?.length ? exploration.tips : DEFAULT_TIPS;
  const section = useRef(null);
  const focusSkill = focus?.focusSkill || '';
  useEffect(() => {
    if (!focus || !section.current) return;
    const wanted = normalise(focusSkill);
    const rows = [...section.current.querySelectorAll('details[data-skill]')];
    const match = wanted && (rows.find(row => normalise(row.dataset.skill) === wanted)
      || rows.find(row => normalise(row.dataset.skill).includes(wanted) || wanted.includes(normalise(row.dataset.skill))));
    if (match) match.open = true;
    const target = match?.querySelector('summary') || section.current.querySelector('h2');
    target.scrollIntoView({ block: 'center' });
    target.focus({ preventScroll: true });
  }, [focus]);
  return <section className="sx-panel" aria-labelledby="sx-explore" ref={section}>
    <div className="sx-eyebrow">Learn &amp; practice</div>
    <h2 id="sx-explore" tabIndex={-1}>Exploration</h2>
    <p className="sx-muted">Explore the skills you will use in {sector.name}.</p>
    {focus && <p className="sx-beacon-pointer" role="status"><strong>Beacon:</strong> {focusSkill ? <>Revisit <b>{focusSkill}</b>.</> : 'Revisit the material for your last question.'} When
      you’re ready, return to your mission review with View submission in the Missions list.</p>}
    {skills.map(skill => <details className="sx-row-card" key={skill} data-skill={skill}>
      <summary>{capitalise(skill)}</summary>
      <p className="sx-muted">Learning materials will appear here when connected to the sector resource catalog.</p>
    </details>)}
    {exploration.links?.length > 0 && <details className="sx-row-card"><summary>Web links</summary>
      <div className="sx-resources">{exploration.links.map(entry => <Resource key={entry.title} entry={entry} />)}</div></details>}
    {exploration.resources?.length > 0 && <details className="sx-row-card"><summary>Resources</summary>
      <div className="sx-resources">{exploration.resources.map(entry => <Resource key={entry.title} entry={entry} />)}</div></details>}
    <details className="sx-row-card"><summary>Tips and hints</summary>
      {tips.map(tip => <p className="sx-hint" key={tip}>{tip}</p>)}</details>
  </section>;
}

function Missions({ sector, progress, done, complete, onMission, onSummary }) {
  const [levels, setLevels] = useState({});
  const total = sector.missions.length;
  return <section className="sx-panel" aria-labelledby="sx-missions">
    <div className="sx-eyebrow">Apply your skills</div>
    <h2 id="sx-missions">Missions</h2>
    <p className="sx-muted">{done} of {total} missions complete</p>
    {sector.missions.map((mission, index) => {
      const difficulty = levels[mission.id] || sector.difficultyLevels[0].id;
      const track = progress.difficultyStates.find(item => item.sectorId === sector.id && item.missionId === mission.id && item.difficulty === difficulty);
      const completed = progress.missions.find(item => item.sectorId === sector.id && item.missionId === mission.id)?.completed;
      const draft = track && ['IN_PROGRESS', 'CHANGES_REQUESTED'].includes(track.status);
      const submitted = track && ['COMPLETED', 'PENDING_REVIEW'].includes(track.status);
      const selectId = `sx-difficulty-${mission.id}`;
      return <article className="sx-mission-row" key={mission.id}>
        <div className="sx-mission-info">
          <strong>Mission {index + 1}{completed && <span className="sx-done-badge">✓ Completed</span>}</strong>
          <small>{mission.title}</small>
          <small className="sx-mission-state">{sector.difficultyLevels.find(level => level.id === difficulty)?.label}: {trackLabel(track)}</small>
        </div>
        <div className="sx-mission-controls">
          <label className="sx-visually-hidden" htmlFor={selectId}>Difficulty for Mission {index + 1}</label>
          <select id={selectId} value={difficulty} onChange={event => setLevels(current => ({ ...current, [mission.id]: event.target.value }))}>
            {sector.difficultyLevels.map(level => <option key={level.id} value={level.id}>{level.label}</option>)}
          </select>
          <button type="button" className={`sx-btn${submitted ? '' : ' primary'}`}
            onClick={() => onMission(mission.id, difficulty, submitted ? { existingRunId: track.activeRunId } : {})}>
            {draft ? 'Continue' : submitted ? 'View submission' : 'Start'}</button>
        </div>
      </article>;
    })}
    <div className="sx-mission-row">
      <div className="sx-mission-info"><strong>Mission Summary</strong><small>Overall performance and cross-sector skill comparison</small></div>
      <button type="button" className="sx-btn" disabled={!complete} onClick={onSummary}>View</button>
    </div>
    <p className="sx-muted sx-small">Every difficulty keeps its own saved work. Completing any one difficulty completes the mission.</p>
  </section>;
}

// Unlocked once every mission in the sector is complete at any one difficulty.
function CheckOut({ sector, sectors, progress, identity, userId, total }) {
  const nextSector = sectors.find(item => item.enabled && item.id !== sector.id
    && !progress.sectors.find(entry => entry.sectorId === item.id)?.completed);
  return <section className="sx-checkout">
    <section className="sx-panel" aria-labelledby="sx-complete-title">
      <h2 className="sx-summary-title" id="sx-complete-title">{sector.name} Sector Complete</h2>
      <p className="sx-summary-sub">{sector.label} &nbsp;|&nbsp; {total} / {total} missions</p>
      <dl className="sx-stat-list">
        <div><dt>Missions completed</dt><dd>{total} / {total}</dd></div>
        <div><dt>Sector status</dt><dd>Complete</dd></div>
        <div><dt>Next sector</dt><dd>{nextSector?.name || 'All available sectors complete'}</dd></div>
      </dl>
      <div className="sx-beacon-note">
        <IdentityBeacon identity={identity} className="sx-note-beacon" />
        <div><strong>Beacon</strong><p>You completed every {sector.name} mission. Try these skills in a new setting.</p></div>
      </div>
    </section>
    <SectorMissionSummary sector={sector} progress={progress} accessKey={sectors.filter(item => item.enabled).map(item => item.id).sort().join(',')} />
    <SectorCheckOutReflection key={sector.id} userId={userId} sector={sector} identity={identity} total={total} />
  </section>;
}

export default function SectorHub({ sector, sectors = [], progress, identity, userId, explorationFocus, onBack, onMission }) {
  const total = sector.missions.length;
  const done = sector.missions.filter(mission => progress.missions.some(item =>
    item.sectorId === sector.id && item.missionId === mission.id && item.completed)).length;
  const complete = Boolean(progress.sectors.find(item => item.sectorId === sector.id)?.completed) || (total > 0 && done === total);
  const showSummary = () => document.getElementById('sx-summary-title')?.scrollIntoView({ block: 'center', behavior: 'smooth' });

  // Before the sector is complete the locked check-out sits at the end of the page; once complete it moves above the work.
  const checkOut = <>
    <div className="sx-section-head sx-checkout-head">
      <h2>Sector Check-Out</h2>
      <span className="sx-muted">{complete ? `${total} of ${total} missions complete` : `Available after all ${total} missions`}</span>
    </div>
    {complete
      ? <CheckOut sector={sector} sectors={sectors} progress={progress} identity={identity} userId={userId} total={total} />
      : <section className="sx-panel sx-locked"><strong>🔒 Sector Check-Out</strong>
        <p className="sx-muted">Complete all {total} missions to view your results and reflect with Beacon. Finishing any one difficulty completes a mission.</p></section>}
  </>;

  return <main className="page sx-page"><div className="sx-wrap">
    <header className="sx-header">
      <div>
        <button type="button" className="sx-back" onClick={onBack}>← Back to Nexus</button>
        <nav className="sx-breadcrumb" aria-label="Breadcrumb">The Nexus &nbsp;/&nbsp; <span aria-current="page">{sector.name}</span></nav>
      </div>
      <div className="sx-header-status">
        <div className="sx-header-count">{done} / {total} missions</div>
        <div className={`sx-header-state${complete ? ' done' : ''}`}>{complete ? '✓ Sector complete' : done > 0 ? 'Sector in progress' : 'Sector entry'}</div>
      </div>
    </header>

    <Introduction sector={sector} />
    {!complete && <SectorEntryCheckIn key={sector.id} userId={userId} sector={sector} identity={identity} />}

    {complete && checkOut}
    <div className="sx-split sx-work">
      <Exploration sector={sector} focus={explorationFocus} />
      <Missions sector={sector} progress={progress} done={done} complete={complete} onMission={onMission} onSummary={showSummary} />
    </div>
    {!complete && checkOut}
  </div></main>;
}
