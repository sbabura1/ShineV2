import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, Check, ChevronDown, ChevronRight, Download, Search, X } from 'lucide-react';
import { Avatar, Empty, Status } from './FacultyViews';
import { activityLabel } from './facultyData';
import {
  DIFFICULTY, LOW_SCORE, connectedStudents, firstPercent, gradebookCsv, isScored, itemAnalysis,
  mean, missionCell, missionColumns, percentLabel, reflectionSummary, results, sectorCell, sectorClassStats, sectorGroups, studentSummary, trackOptions, trackStats,
} from './scoreStats';
import './faculty-scores.css';

const dateLabel = value => value ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value)) : '—';
const minutesLabel = value => value == null ? '—' : value < 1 ? '< 1 min' : value < 90 ? `${Math.round(value)} min` : `${(value / 60).toFixed(1)} h`;

// One hover/focus tooltip for every chart on the page.
function useTooltip() {
  const [tip, setTip] = useState(null);
  const bind = text => ({
    onMouseMove: event => setTip({ text, x: event.clientX, y: event.clientY }),
    onMouseLeave: () => setTip(null),
    onFocus: event => { const box = event.currentTarget.getBoundingClientRect(); setTip({ text, x: box.left + box.width / 2, y: box.top }); },
    onBlur: () => setTip(null),
    tabIndex: 0, 'aria-label': text,
  });
  const node = tip && <div className="fs-tooltip" role="tooltip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>;
  return [bind, node];
}

function LowFlag() { return <span className="fs-low" title={`Below ${LOW_SCORE}%`}><AlertTriangle size={13} aria-hidden="true" /><span className="fd-sr-only">Below {LOW_SCORE}%</span></span>; }

// ---------- Gradebook ----------
// Starts as one column per sector (average + missions submitted); a sector header opens its missions.
export function Gradebook({ classroom, sector: focus, onSelectStudent, onFocusSector }) {
  const columns = useMemo(() => missionColumns(classroom), [classroom]);
  const groups = useMemo(() => sectorGroups(columns), [columns]);
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState('final');
  const group = groups.find(item => item.sectorId === focus) || null;
  const students = connectedStudents(classroom).filter(student => `${student.name} ${student.email}`.toLowerCase().includes(search.toLowerCase()));
  const value = result => result ? (mode === 'final' ? result.percentage : firstPercent(result)) : null;
  const studentAverage = student => mean((group ? group.columns : columns).map(column => value(missionCell(student, column).best)).filter(item => item != null));
  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([gradebookCsv(classroom, group ? group.columns : columns)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `${classroom.course.replace(/[^a-z0-9]/gi, '-')}-${group ? group.sectorId : 'all'}-gradebook.csv`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const studentHeader = student => <th scope="row" className="fs-sticky"><button className="fs-student-link" onClick={() => onSelectStudent(student)}><span className="fd-person"><Avatar name={student.name} /><span><strong>{student.name}</strong><small>{activityLabel(student.lastActive)}</small></span></span></button></th>;
  return <section className="fd-panel"><div className="fd-section-heading"><div>
      {group && <button className="fd-text-button fs-crumb" onClick={() => onFocusSector(null)}><ArrowLeft size={15} />All sectors</button>}
      <h2>{group ? `${group.sectorName} gradebook` : 'Gradebook'}</h2>
      <p className="fd-section-description">{group ? `Every ${group.sectorName} mission. Each cell shows the student's best score across difficulties.` : 'Each sector shows the student\'s average across its missions. Open a sector to see its missions.'}</p></div>
    <button className="fd-button fd-secondary" onClick={exportCsv} disabled={!students.length}><Download size={16} />Export CSV</button></div>
    <div className="fd-toolbar">
      <label className="fd-search"><Search size={17} /><span className="fd-sr-only">Search students</span><input placeholder="Search students…" value={search} onChange={event => setSearch(event.target.value)} /></label>
      <div className="fs-filters">
        {groups.length > 1 && <select aria-label="Sector" value={group ? group.sectorId : 'all'} onChange={event => onFocusSector(event.target.value === 'all' ? null : event.target.value)}><option value="all">All sectors (summary)</option>{groups.map(item => <option key={item.sectorId} value={item.sectorId}>{item.sectorName}</option>)}</select>}
        <div className="fs-segmented" role="group" aria-label="Score shown">
          <button type="button" aria-pressed={mode === 'final'} onClick={() => setMode('final')}>Final score</button>
          <button type="button" aria-pressed={mode === 'first'} onClick={() => setMode('first')}>First attempt</button>
        </div>
      </div>
    </div>
    {!columns.length ? <Empty title="No missions yet">Allow a sector in class settings to see its missions here.</Empty>
      : !students.length ? <Empty title={search ? 'No matching students' : 'No connected students yet'}>{search ? 'Try a different name.' : 'Scores appear once students join with your class code and submit missions.'}</Empty>
      : group ? <div className="fd-table-wrap fs-grade-wrap"><table className="fd-table fs-gradebook fs-table">
        <thead><tr><th scope="col" className="fs-sticky">Student</th>{group.columns.map(column => <th scope="col" key={column.key}><span className="fs-col-sector">Mission {column.number}</span><span className="fs-col-title">{column.title}</span></th>)}<th scope="col" className="fd-numeric">{group.sectorName} average</th></tr></thead>
        <tbody>{students.map(student => <tr key={student.id}>
          {studentHeader(student)}
          {group.columns.map(column => {
            const cell = missionCell(student, column);
            const score = value(cell.best);
            return <td key={column.key}><button className="fs-cell" onClick={() => onSelectStudent(student, column)} aria-label={`${student.name}, ${column.title}: ${score == null ? (cell.pending ? 'awaiting review' : cell.draft ? 'in progress' : 'not started') : `${percentLabel(score)}, ${DIFFICULTY[cell.best.difficulty]}`}`}>
              {score != null ? <><strong>{percentLabel(score)}{score < LOW_SCORE && <LowFlag />}</strong><small>{mode === 'final' && cell.best.firstAttempt ? `1st ${percentLabel(firstPercent(cell.best))}${cell.best.reviewStatus === 'OPEN' ? ' · ' : ''}` : ''}{cell.best.reviewStatus === 'OPEN' ? 'reviewing' : ''}</small><span className="fs-difficulty">{DIFFICULTY[cell.best.difficulty]}</span></>
                : cell.pending ? <span className="fd-status">Awaiting review</span>
                : cell.draft ? <small>In progress · {cell.draft.answeredCount} answered</small>
                : <span className="fs-empty-cell" aria-hidden="true">—</span>}
            </button></td>;
          })}
          <td className="fd-numeric"><strong>{percentLabel(studentAverage(student))}</strong></td>
        </tr>)}</tbody>
        <tfoot><tr><th scope="row" className="fs-sticky">Class average</th>{group.columns.map(column => {
          const values = students.map(student => value(missionCell(student, column).best)).filter(item => item != null);
          return <td key={column.key}><strong>{percentLabel(mean(values))}</strong><small>{values.length}/{students.length} submitted</small></td>;
        })}<td className="fd-numeric"><strong>{percentLabel(mean(students.map(studentAverage).filter(item => item != null)))}</strong></td></tr></tfoot>
      </table></div>
      : <div className="fd-table-wrap fs-grade-wrap"><table className="fd-table fs-gradebook fs-summary fs-table">
        <thead><tr><th scope="col" className="fs-sticky">Student</th>{groups.map(item => <th scope="col" key={item.sectorId}><button className="fs-col-button" onClick={() => onFocusSector(item.sectorId)} aria-label={`Open ${item.sectorName} missions`}><span className="fs-col-sector">{item.columns.length} missions</span><span className="fs-col-title">{item.sectorName} <ChevronRight size={14} aria-hidden="true" /></span></button></th>)}<th scope="col" className="fd-numeric">Overall average</th></tr></thead>
        <tbody>{students.map(student => <tr key={student.id}>
          {studentHeader(student)}
          {groups.map(item => {
            const cell = sectorCell(student, item, mode);
            return <td key={item.sectorId}><button className="fs-cell" onClick={() => onFocusSector(item.sectorId)} aria-label={`${student.name}, ${item.sectorName}: ${cell.average == null ? 'no scores' : percentLabel(cell.average)}, ${cell.completed} of ${cell.total} missions`}>
              {cell.average != null ? <strong>{percentLabel(cell.average)}{cell.average < LOW_SCORE && <LowFlag />}</strong> : <span className="fs-empty-cell" aria-hidden="true">—</span>}
              <small>{cell.completed}/{cell.total} missions{cell.inProgress ? ` · ${cell.inProgress} in progress` : ''}</small>
              {cell.total > 0 && <span className="fs-mini-track" aria-hidden="true"><span style={{ width: `${cell.completed / cell.total * 100}%` }} /></span>}
            </button></td>;
          })}
          <td className="fd-numeric"><strong>{percentLabel(studentAverage(student))}</strong></td>
        </tr>)}</tbody>
        <tfoot><tr><th scope="row" className="fs-sticky">Class average</th>{groups.map(item => {
          const stats = sectorClassStats(classroom, item);
          return <td key={item.sectorId}><strong>{percentLabel(stats.average)}</strong><small>{stats.submitted}/{stats.possible} missions submitted</small></td>;
        })}<td className="fd-numeric"><strong>{percentLabel(mean(students.map(studentAverage).filter(item => item != null)))}</strong></td></tr></tfoot>
      </table></div>}
    <p className="fd-panel-footnote">{group ? 'The tag under each score is the difficulty the student chose. “Reviewing” means the student has not finished their retakes yet. A dash means not started.' : 'Sector scores average the best result for each mission the student has submitted. The bar shows missions submitted.'} <AlertTriangle size={12} aria-hidden="true" /> marks scores below {LOW_SCORE}%.</p>
  </section>;
}

// ---------- Charts ----------
function Histogram({ bands, bind, caption }) {
  const max = Math.max(1, ...bands.map(band => band.count));
  return <figure className="fs-chart">
    <div className="fs-histogram" role="img" aria-label={`${caption}: ${bands.map(band => `${band.label} ${band.count}`).join(', ')}`}>
      {bands.map(band => <div className="fs-hist-col" key={band.id}>
        <span className="fs-hist-value">{band.count || ''}</span>
        <div className="fs-hist-track"><div className="fs-hist-bar" style={{ height: `${band.count / max * 100}%` }} {...bind(`${band.label}: ${band.count} ${band.count === 1 ? 'student' : 'students'}`)} /></div>
        <span className="fs-hist-label">{band.label}</span>
      </div>)}
    </div>
    <figcaption className="fd-sr-only">{caption}</figcaption>
  </figure>;
}

function TallyBars({ items, total, bind, empty }) {
  if (!items.length) return <p className="fd-muted">{empty}</p>;
  const max = Math.max(1, ...items.map(item => item.count));
  return <ul className="fs-tally">{items.map(item => <li key={item.label}>
    <span className="fs-tally-label">{item.label}</span>
    <span className="fs-tally-track"><span className="fs-tally-bar" style={{ width: `${item.count / max * 100}%` }} {...bind(`${item.label}: ${item.count} of ${total}`)} /></span>
    <span className="fs-tally-count">{item.count}</span>
  </li>)}</ul>;
}

// ---------- Insights ----------
export function Insights({ classroom, onSelectStudent }) {
  const options = useMemo(() => trackOptions(classroom), [classroom]);
  const [pick, setPick] = useState({});
  const [distributionMode, setDistributionMode] = useState('final');
  const [bind, tooltip] = useTooltip();
  // Sector → Mission → Difficulty, each step offering only what has submissions.
  const unique = (list, id) => list.filter((item, index) => list.findIndex(other => id(other) === id(item)) === index);
  const sectorChoices = unique(options, item => item.column.sectorId);
  const sectorId = sectorChoices.some(item => item.column.sectorId === pick.sector) ? pick.sector : sectorChoices[0]?.column.sectorId;
  const missionChoices = unique(options.filter(item => item.column.sectorId === sectorId), item => item.column.missionId);
  const missionId = missionChoices.some(item => item.column.missionId === pick.mission) ? pick.mission : missionChoices[0]?.column.missionId;
  const levelChoices = options.filter(item => item.column.sectorId === sectorId && item.column.missionId === missionId);
  const key = (levelChoices.find(item => item.difficulty === pick.difficulty) || levelChoices[0])?.key;
  if (!key) return <section className="fd-panel"><Empty title="No mission results yet">Insights appear after students submit their first scored mission.</Empty></section>;
  const option = options.find(item => item.key === key);
  const stats = trackStats(classroom, key);
  const items = itemAnalysis(classroom, key, stats.rows);
  const reflections = reflectionSummary(stats.rows);
  const gained = stats.rows.length ? mean(stats.rows.map(row => (row.result.score ?? 0) - (row.result.firstAttempt?.score ?? row.result.score ?? 0))) : null;
  const hardest = [...items].filter(item => item.total).sort((a, b) => a.firstCorrect / a.total - b.firstCorrect / b.total)[0];
  return <>
    <div className="fs-insights-head">
      <label className="fs-track-picker"><span>Sector</span><select value={sectorId} onChange={event => setPick({ sector: event.target.value })}>{sectorChoices.map(item => <option key={item.column.sectorId} value={item.column.sectorId}>{item.column.sectorName}</option>)}</select></label>
      <label className="fs-track-picker fs-track-mission"><span>Mission</span><select value={missionId} onChange={event => setPick(current => ({ sector: current.sector, mission: event.target.value }))}>{missionChoices.map(item => <option key={item.column.missionId} value={item.column.missionId}>Mission {item.column.number}: {item.column.title}</option>)}</select></label>
      <label className="fs-track-picker"><span>Difficulty</span><select value={option.difficulty} onChange={event => setPick(current => ({ ...current, mission: missionId, difficulty: event.target.value }))}>{levelChoices.map(item => <option key={item.difficulty} value={item.difficulty}>{DIFFICULTY[item.difficulty]}</option>)}</select></label>
    </div>
    <dl className="fd-metrics fs-metrics">
      <div><dt>Submitted</dt><dd>{stats.submitted}<span className="fs-of">/{stats.students}</span></dd><small>{Math.round(stats.submitted / (stats.students || 1) * 100)}% of class · {stats.started - stats.submitted > 0 ? `${stats.started - stats.submitted} in progress` : 'none in progress'}</small></div>
      <div><dt>Average score</dt><dd>{percentLabel(stats.averageFinal)}</dd><small>First attempt {percentLabel(stats.averageFirst)}</small></div>
      <div><dt>Median · range</dt><dd>{percentLabel(stats.median)}</dd><small>{percentLabel(stats.low)} – {percentLabel(stats.high)}</small></div>
      <div><dt>Typical time</dt><dd>{minutesLabel(stats.minutes)}</dd><small>Median, start to submit</small></div>
    </dl>
    <div className="fs-grid">
      <section className="fd-panel"><div className="fd-section-heading"><h2>Score distribution</h2>
        <div className="fs-segmented" role="group" aria-label="Distribution of"><button type="button" aria-pressed={distributionMode === 'final'} onClick={() => setDistributionMode('final')}>Final</button><button type="button" aria-pressed={distributionMode === 'first'} onClick={() => setDistributionMode('first')}>First attempt</button></div></div>
        <p className="fd-section-description">Students per score band{distributionMode === 'final' ? ', after retakes' : ', before retakes'}.</p>
        <Histogram bands={distributionMode === 'final' ? stats.distribution : stats.distributionFirst} bind={bind} caption={`${option.label} score distribution`} />
      </section>
      <section className="fd-panel"><div className="fd-section-heading"><h2>Retake impact</h2></div>
        <p className="fd-section-description">Each incorrect question can be retaken once.</p>
        <dl className="fs-impact">
          <div><dt>Questions missed on first attempt</dt><dd>{stats.missedFirst}</dd></div>
          <div><dt>Retaken</dt><dd>{stats.retaken}<small>{stats.missedFirst ? ` · ${Math.round(stats.retaken / stats.missedFirst * 100)}% of misses` : ''}</small></dd></div>
          <div><dt>Correct on retake</dt><dd>{stats.retakeCorrect}<small>{stats.retaken ? ` · ${Math.round(stats.retakeCorrect / stats.retaken * 100)}% success` : ''}</small></dd></div>
          <div><dt>Average points gained</dt><dd>{gained == null ? '—' : `+${gained.toFixed(1)}`}</dd></div>
          <div><dt>Finished review</dt><dd>{stats.finalized}/{stats.submitted}</dd></div>
        </dl>
      </section>
    </div>
    <section className="fd-panel fs-section"><div className="fd-section-heading"><div><h2>Question analysis</h2><p className="fd-section-description">{hardest ? `Hardest on first attempt: Q${hardest.number} ${hardest.label}.` : 'How the class answered each question.'}</p></div>
      <ul className="fs-legend" aria-label="Legend"><li><span className="fs-key fs-key-1" />Correct first time</li><li><span className="fs-key fs-key-2" />Correct on retake</li><li><span className="fs-key fs-key-track" />Still incorrect</li></ul></div>
      <div className="fd-table-wrap"><table className="fd-table fs-items fs-table fs-centered"><thead><tr><th scope="col">Question</th><th scope="col">Correct (of {stats.submitted})</th><th scope="col" className="fd-numeric">First time</th><th scope="col" className="fd-numeric">After retake</th><th scope="col">Most common wrong answer</th></tr></thead>
        <tbody>{items.map(item => {
          const first = item.total ? item.firstCorrect / item.total * 100 : 0;
          const after = item.total ? (item.firstCorrect + item.gained) / item.total * 100 : 0;
          return <tr key={item.id}>
            <th scope="row"><span className="fs-q"><span className="fs-q-number">Q{item.number}</span><span><strong>{item.label}</strong><small title={item.prompt}>{item.prompt}</small></span></span></th>
            <td><span className="fs-stack">
              {item.firstCorrect > 0 && <span className="fs-seg fs-seg-1" style={{ width: `${first}%` }} {...bind(`Q${item.number} correct first time: ${item.firstCorrect} of ${item.total}`)} />}
              {item.gained > 0 && <span className="fs-seg fs-seg-2" style={{ width: `${after - first}%` }} {...bind(`Q${item.number} correct on retake: ${item.gained} of ${item.total}`)} />}
            </span></td>
            <td className="fd-numeric">{item.total ? `${Math.round(first)}%` : '—'}</td>
            <td className="fd-numeric">{item.total ? `${Math.round(after)}%` : '—'}</td>
            <td>{item.commonWrong ? <span className="fs-wrong">{item.commonWrong.label}<small>{item.commonWrong.count} {item.commonWrong.count === 1 ? 'student' : 'students'}</small></span> : <span className="fd-muted">—</span>}</td>
          </tr>;
        })}</tbody></table></div>
    </section>
    <div className="fs-grid">
      <section className="fd-panel"><div className="fd-section-heading"><h2>What got in the way</h2><span>{reflections.total} check-ins · {reflections.skipped} skipped</span></div>
        <p className="fd-section-description">Reasons students chose after a retake that was still incorrect.</p>
        <TallyBars items={reflections.reasons} total={reflections.total - reflections.skipped} bind={bind} empty="No check-in reasons yet." /></section>
      <section className="fd-panel"><div className="fd-section-heading"><h2>Strategies chosen</h2></div>
        <p className="fd-section-description">What students said would help them move forward.</p>
        <TallyBars items={reflections.strategies} total={reflections.total - reflections.skipped} bind={bind} empty="No strategies chosen yet." /></section>
    </div>
    <section className="fd-panel fs-section"><div className="fd-section-heading"><h2>Student results</h2><span>{stats.rows.length} submitted</span></div>
      <div className="fd-table-wrap"><table className="fd-table fs-table fs-centered"><thead><tr><th scope="col">Student</th><th scope="col" className="fd-numeric">First attempt</th><th scope="col" className="fd-numeric">Final</th><th scope="col" className="fd-numeric">Retakes</th><th scope="col">Review</th><th scope="col">Submitted</th><th><span className="fd-sr-only">Open</span></th></tr></thead>
        <tbody>{[...stats.rows].sort((a, b) => a.result.percentage - b.result.percentage).map(({ student, result }) => {
          const retaken = (result.questions || []).filter(question => question.retried);
          return <tr key={student.id}><td><div className="fd-person"><Avatar name={student.name} /><strong>{student.name}</strong></div></td>
            <td className="fd-numeric">{percentLabel(firstPercent(result))}</td>
            <td className="fd-numeric"><strong>{percentLabel(result.percentage)}</strong>{result.percentage < LOW_SCORE && <LowFlag />}</td>
            <td className="fd-numeric">{retaken.length ? `${retaken.filter(question => question.retryCorrect).length}/${retaken.length} correct` : '—'}</td>
            <td><span className={`fd-status ${result.reviewStatus === 'FINAL' ? 'fd-status-connected' : ''}`}>{result.reviewStatus === 'FINAL' ? 'Finished' : result.reviewStatus === 'OPEN' ? 'Reviewing' : '—'}</span></td>
            <td>{dateLabel(result.submittedAt)}</td>
            <td><button className="fd-icon-button" aria-label={`Open ${student.name}'s report`} onClick={() => onSelectStudent(student, option.column)}><ChevronRight size={18} /></button></td></tr>;
        })}</tbody></table></div>
    </section>
    {tooltip}
  </>;
}

// ---------- Student report ----------
export function StudentReport({ classroom, student, focus }) {
  const columns = missionColumns(classroom);
  const summary = studentSummary(student);
  const scored = results(student).filter(isScored);
  const [open, setOpen] = useState(() => {
    const target = focus && scored.find(item => item.sectorId === focus.sectorId && item.missionId === focus.missionId);
    return target ? target.runId : null;
  });
  const columnFor = result => columns.find(column => column.sectorId === result.sectorId && column.missionId === result.missionId);
  return <div className="fs-report">
    <Status student={student} />
    <dl className="fs-report-stats">
      <div><dt>Average mission score</dt><dd>{percentLabel(summary.average)}</dd></div>
      <div><dt>First-attempt average</dt><dd>{percentLabel(summary.firstAverage)}</dd></div>
      <div><dt>Missions completed</dt><dd>{student.missions}</dd></div>
      <div><dt>Retakes correct</dt><dd>{summary.retakes ? `${summary.retakesCorrect}/${summary.retakes}` : '—'}</dd></div>
      <div><dt>Baseline accuracy</dt><dd>{student.accuracy == null ? '—' : `${student.accuracy}%`}</dd></div>
      <div><dt>Last active</dt><dd>{activityLabel(student.lastActive)}</dd></div>
    </dl>
    <h3 className="fs-report-heading">Mission results</h3>
    {!scored.length && !(student.drafts || []).length && <p className="fd-muted">No missions submitted yet.</p>}
    {sectorGroups(columns).map(group => ({ group, list: scored.filter(result => result.sectorId === group.sectorId), cell: sectorCell(student, group) }))
      .concat(scored.some(result => !columns.some(column => column.sectorId === result.sectorId)) ? [{ group: { sectorId: 'other', sectorName: 'Other', columns: [] }, list: scored.filter(result => !columns.some(column => column.sectorId === result.sectorId)), cell: null }] : [])
      .filter(({ list }) => list.length).map(({ group, list, cell }) => <section className="fs-report-sector" key={group.sectorId} aria-label={group.sectorName}>
      <div className="fs-report-sector-head"><strong>{group.sectorName}</strong>{cell && <span>{percentLabel(cell.average)} average · {cell.completed}/{cell.total} missions</span>}</div>
    <ul className="fs-report-list">{list.map(result => {
      const column = columnFor(result);
      const bank = classroom.questionBank?.[`${result.sectorId}/${result.missionId}/${result.difficulty}`] || [];
      const expanded = open === result.runId;
      return <li key={result.runId}>
        <button className="fs-report-row" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : result.runId)}>
          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          <span className="fs-report-title"><strong>{column ? `Mission ${column.number}: ${column.title}` : result.missionId}</strong><small>{column?.sectorName} · {DIFFICULTY[result.difficulty]} · {dateLabel(result.submittedAt)}</small></span>
          <span className="fs-report-score"><strong>{percentLabel(result.percentage)}</strong><small>1st {percentLabel(firstPercent(result))}</small></span>
        </button>
        {expanded && <ol className="fs-question-list">{(result.questions || []).map((question, index) => {
          const meta = bank.find(item => item.id === question.questionId);
          const ok = question.correct || question.retryCorrect;
          const checkIn = (result.checkIns || []).find(item => item.questionId === question.questionId);
          return <li key={question.questionId}>
            <span className={`fs-mark ${ok ? 'yes' : 'no'}`}>{ok ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}<span className="fd-sr-only">{ok ? 'Correct' : 'Incorrect'}</span></span>
            <span><strong>Q{index + 1} {meta?.skillLabel || ''}</strong>
              <small>{question.correct ? 'Correct first time' : question.retried ? (question.retryCorrect ? 'Incorrect first time · correct on retake' : 'Incorrect first time · retake also incorrect') : 'Incorrect · not retaken'}</small>
              {checkIn && <small className="fs-checkin">Check-in: {checkIn.skipped ? 'skipped' : `${(checkIn.reasons || []).join('; ')}${checkIn.strategy ? ` → ${checkIn.strategy}` : ''}`}</small>}</span>
          </li>;
        })}</ol>}
      </li>;
    })}</ul></section>)}
    {(student.drafts || []).length > 0 && <><h3 className="fs-report-heading">In progress</h3><ul className="fs-draft-list">{student.drafts.map(draft => {
      const column = columns.find(item => item.sectorId === draft.sectorId && item.missionId === draft.missionId);
      return <li key={`${draft.missionId}/${draft.difficulty}`}><span>{column ? `Mission ${column.number}: ${column.title}` : draft.missionId} · {DIFFICULTY[draft.difficulty]}</span><small>{draft.answeredCount} answered · {activityLabel(draft.updatedAt)}</small></li>;
    })}</ul></>}
    <p className="fd-form-note">Scores come from submitted missions. Check-in notes students write for themselves are kept private.</p>
  </div>;
}

