// Score calculations for the faculty Gradebook, Insights and student reports.
// Inputs come from GET /v1/faculty/classes/{id}: student.missionResults, student.drafts, classroom.questionBank.

export const DIFFICULTY = { beginning: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };
export const DIFFICULTY_SHORT = { beginning: 'B', intermediate: 'I', advanced: 'A' };
export const BANDS = [
  { id: '0-59', label: 'Below 60%', min: 0, max: 59.999 },
  { id: '60-69', label: '60–69%', min: 60, max: 69.999 },
  { id: '70-79', label: '70–79%', min: 70, max: 79.999 },
  { id: '80-89', label: '80–89%', min: 80, max: 89.999 },
  { id: '90-100', label: '90–100%', min: 90, max: 100 },
];
export const LOW_SCORE = 60;

const round = value => value == null || Number.isNaN(value) ? null : Math.round(value);
export const mean = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
export const median = values => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
export const percentLabel = value => value == null ? '—' : `${round(value)}%`;

export const isScored = result => result.status === 'COMPLETED' && result.maximumScore > 0;
export const finalPercent = result => isScored(result) ? result.percentage : null;
export const firstPercent = result => !isScored(result) ? null
  : result.firstAttempt ? result.firstAttempt.percentage : result.percentage;
export const results = student => student.missionResults || [];
export const connectedStudents = classroom => (classroom.students || []).filter(student => student.connected);

// Missions the class can see: allowed sectors plus any sector that already has results.
export function missionColumns(classroom) {
  const students = connectedStudents(classroom);
  const withResults = new Set(students.flatMap(student => results(student).map(item => item.sectorId)));
  const allowed = new Set(classroom.allowedSectors ?? classroom.monitored ?? []);
  return (classroom.sectors || []).filter(sector => allowed.has(sector.id) || withResults.has(sector.id))
    .flatMap(sector => (sector.missions || []).map((mission, index) => ({
      key: `${sector.id}/${mission.id}`, sectorId: sector.id, missionId: mission.id, sectorName: sector.name,
      title: mission.title, number: index + 1,
    })));
}

// The gradebook cell for a mission: the best final score across difficulties, or the draft in progress.
export function missionCell(student, column) {
  const attempts = results(student).filter(item => item.sectorId === column.sectorId && item.missionId === column.missionId);
  const scored = attempts.filter(isScored).sort((a, b) => b.percentage - a.percentage);
  const pending = attempts.find(item => item.status === 'PENDING_REVIEW');
  const draft = (student.drafts || []).find(item => item.sectorId === column.sectorId && item.missionId === column.missionId);
  return { best: scored[0] || null, attempts, pending: pending || null, draft: draft || null };
}

export function studentSummary(student) {
  const scored = results(student).filter(isScored);
  const finals = scored.map(finalPercent);
  const firsts = scored.map(firstPercent);
  const retaken = scored.flatMap(item => item.questions || []).filter(question => question.retried);
  return {
    scoredCount: scored.length,
    average: mean(finals), firstAverage: mean(firsts),
    retakes: retaken.length, retakesCorrect: retaken.filter(question => question.retryCorrect).length,
    openReviews: scored.filter(item => item.reviewStatus === 'OPEN').length,
    pendingReviews: results(student).filter(item => item.status === 'PENDING_REVIEW').length,
    drafts: (student.drafts || []).length,
    lowScores: scored.filter(item => item.percentage < LOW_SCORE).length,
  };
}

export function trackKey(result) { return `${result.sectorId}/${result.missionId}/${result.difficulty}`; }

// Every mission + difficulty that has at least one submission, for the Insights picker.
export function trackOptions(classroom) {
  const columns = missionColumns(classroom);
  const keys = new Set(connectedStudents(classroom).flatMap(student => results(student).filter(isScored).map(trackKey)));
  return columns.flatMap(column => Object.keys(DIFFICULTY).filter(level => keys.has(`${column.key}/${level}`)).map(level => ({
    key: `${column.key}/${level}`, column, difficulty: level,
    label: `${column.sectorName} · Mission ${column.number}: ${column.title} · ${DIFFICULTY[level]}`,
  })));
}

const minutesBetween = (start, end) => {
  const value = (new Date(end) - new Date(start)) / 60000;
  return Number.isFinite(value) && value > 0 ? value : null;
};

export function trackStats(classroom, key) {
  const students = connectedStudents(classroom);
  const rows = students.map(student => ({ student, result: results(student).find(item => trackKey(item) === key && isScored(item)) })).filter(row => row.result);
  const finals = rows.map(row => finalPercent(row.result));
  const firsts = rows.map(row => firstPercent(row.result));
  const questions = rows.flatMap(row => row.result.questions || []);
  const missedFirst = questions.filter(question => !question.correct);
  const retaken = questions.filter(question => question.retried);
  const minutes = rows.map(row => minutesBetween(row.result.startedAt, row.result.submittedAt)).filter(value => value != null && value < 24 * 60);
  const [sectorId, missionId] = key.split('/');
  const started = students.filter(student => results(student).some(item => item.sectorId === sectorId && item.missionId === missionId)
    || (student.drafts || []).some(item => item.sectorId === sectorId && item.missionId === missionId)).length;
  return {
    rows, submitted: rows.length, students: students.length, started,
    averageFinal: mean(finals), averageFirst: mean(firsts), median: median(finals),
    high: finals.length ? Math.max(...finals) : null, low: finals.length ? Math.min(...finals) : null,
    minutes: median(minutes),
    missedFirst: missedFirst.length, retaken: retaken.length, retakeCorrect: retaken.filter(question => question.retryCorrect).length,
    finalized: rows.filter(row => row.result.reviewStatus === 'FINAL').length,
    distribution: BANDS.map(band => ({ ...band, count: finals.filter(value => value >= band.min && value <= band.max).length })),
    distributionFirst: BANDS.map(band => ({ ...band, count: firsts.filter(value => value >= band.min && value <= band.max).length })),
  };
}

// Per-question item analysis: first-attempt correct, gained on retake, most common wrong answer.
export function itemAnalysis(classroom, key, rows) {
  const bank = classroom.questionBank?.[key] || [];
  const order = bank.length ? bank : [...new Map(rows.flatMap(row => row.result.questions || []).map(question => [question.questionId, { id: question.questionId }])).values()];
  return order.map((question, index) => {
    const answers = rows.map(row => (row.result.questions || []).find(item => item.questionId === question.id)).filter(Boolean);
    const firstCorrect = answers.filter(item => item.correct).length;
    const gained = answers.filter(item => !item.correct && item.retryCorrect).length;
    const wrong = {};
    answers.filter(item => !item.correct && item.answer != null).forEach(item => { wrong[item.answer] = (wrong[item.answer] || 0) + 1; });
    const [commonId, commonCount] = Object.entries(wrong).sort((a, b) => b[1] - a[1])[0] || [];
    const option = question.options?.find(entry => entry.id === commonId);
    return {
      id: question.id, number: index + 1, label: question.skillLabel || `Question ${index + 1}`, prompt: question.prompt || '',
      total: answers.length, firstCorrect, gained, stillWrong: answers.length - firstCorrect - gained,
      retaken: answers.filter(item => item.retried).length,
      commonWrong: commonId ? { label: option ? `${option.label ? `${option.label}. ` : ''}${option.text}` : commonId, count: commonCount } : null,
    };
  });
}

export function reflectionSummary(rows) {
  const checkIns = rows.flatMap(row => row.result.checkIns || []);
  const tally = values => Object.entries(values.reduce((counts, value) => ({ ...counts, [value]: (counts[value] || 0) + 1 }), {}))
    .map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
  const answered = checkIns.filter(item => !item.skipped);
  return { total: checkIns.length, skipped: checkIns.length - answered.length,
    reasons: tally(answered.flatMap(item => item.reasons || [])), strategies: tally(answered.map(item => item.strategy).filter(Boolean)) };
}

// Students who may need support, with the reasons, most urgent first.
export function attentionList(classroom) {
  const week = 7 * 24 * 60 * 60 * 1000;
  return connectedStudents(classroom).map(student => {
    const summary = studentSummary(student);
    const reasons = [];
    if (summary.average != null && summary.average < LOW_SCORE) reasons.push(`Average mission score ${percentLabel(summary.average)}`);
    else if (summary.lowScores) reasons.push(`${summary.lowScores} mission ${summary.lowScores === 1 ? 'score' : 'scores'} below ${LOW_SCORE}%`);
    if (!student.lastActive) reasons.push('Has not started yet');
    else if (Date.now() - new Date(student.lastActive) > week) reasons.push('No activity in the last 7 days');
    const confused = results(student).flatMap(item => item.checkIns || []).filter(item => (item.reasons || []).includes('A concept is still confusing')).length;
    if (confused) reasons.push('Said a concept is still confusing');
    return { student, summary, reasons };
  }).filter(item => item.reasons.length).sort((a, b) => b.reasons.length - a.reasons.length || (a.summary.average ?? 101) - (b.summary.average ?? 101));
}

export function classScoreMetrics(classroom) {
  const students = connectedStudents(classroom);
  const scored = students.flatMap(student => results(student).filter(isScored));
  const retaken = scored.flatMap(item => item.questions || []).filter(question => question.retried);
  return {
    submissions: scored.length,
    averageFinal: mean(scored.map(finalPercent)), averageFirst: mean(scored.map(firstPercent)),
    retakes: retaken.length, retakeSuccess: retaken.length ? retaken.filter(question => question.retryCorrect).length / retaken.length * 100 : null,
  };
}

export function gradebookCsv(classroom, columns) {
  const quote = value => '"' + String(value ?? '').replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"', '""') + '"';
  const header = ['Student', 'Email', ...columns.flatMap(column => [`${column.sectorName} M${column.number} ${column.title} — final %`, 'First attempt %', 'Difficulty']), 'Average final %', 'Baseline %'];
  const lines = connectedStudents(classroom).map(student => {
    const cells = columns.flatMap(column => {
      const { best } = missionCell(student, column);
      return best ? [round(best.percentage), round(firstPercent(best)), DIFFICULTY[best.difficulty]] : ['', '', ''];
    });
    return [student.name, student.email, ...cells, round(studentSummary(student).average) ?? '', student.accuracy ?? ''];
  });
  return [header, ...lines].map(line => line.map(quote).join(',')).join('\r\n');
}

// ---------- Sector-level views (Gradebook summary, Overview panel, grouped reports) ----------
export function sectorGroups(columns) {
  const groups = [];
  columns.forEach(column => {
    let group = groups.find(item => item.sectorId === column.sectorId);
    if (!group) { group = { sectorId: column.sectorId, sectorName: column.sectorName, columns: [] }; groups.push(group); }
    group.columns.push(column);
  });
  return groups;
}

// A student's standing in one sector: average of their best mission scores, and missions submitted.
export function sectorCell(student, group, mode = 'final') {
  const bests = group.columns.map(column => missionCell(student, column).best).filter(Boolean);
  const values = bests.map(best => mode === 'final' ? best.percentage : firstPercent(best));
  const inProgress = group.columns.filter(column => { const cell = missionCell(student, column); return !cell.best && (cell.draft || cell.pending); }).length;
  return { average: mean(values), completed: bests.length, total: group.columns.length, inProgress };
}

export function sectorClassStats(classroom, group) {
  const students = connectedStudents(classroom);
  const cells = students.map(student => sectorCell(student, group));
  const values = students.flatMap(student => group.columns.map(column => missionCell(student, column).best).filter(Boolean).map(best => best.percentage));
  return {
    average: mean(values), submitted: values.length, possible: students.length * group.columns.length,
    started: cells.filter(cell => cell.completed || cell.inProgress).length, students: students.length,
    below: cells.filter(cell => cell.average != null && cell.average < LOW_SCORE).length,
  };
}
