const fs = require('fs');
const path = require('path');
const { AI_ERRORS } = require('./errors');

// M8 – Role-based weekly AI summary (FR-M8-01 – FR-M8-06, NFR-03).
// The one entry point of the AI module (docs/SDD.md):
//   1. collect the child's records of the week that the caller may read,
//   2. build the role's prompt with each record's source id,
//   3. call the provider (Gemini or mock),
//   4. check the answer: JSON shape, length, no diagnosis or treatment
//      wording, and keep only source ids that were actually sent.

const PROMPTS = {
  parent: fs.readFileSync(path.join(__dirname, 'prompts', 'parent.md'), 'utf8'),
  specialist: fs.readFileSync(path.join(__dirname, 'prompts', 'specialist.md'), 'utf8'),
};

// FR-M8-03: what each relation may read, from the access table in docs/SDD.md.
// Documents (M6) are not summarized; the child has no access to summaries.
const READABLE_RECORDS = {
  parent: ['event', 'task', 'entry'],
  specialist: ['event', 'task', 'entry'],
};

const MAX_SUMMARY_LENGTH = 4000;
const MAX_RECORD_TEXT = 500;
const EMPTY_WEEK_TEXT = 'Seçilen haftada özetlenecek kayıt yok.';

const AREA_LABELS = {
  language: 'Dil',
  motor: 'Motor',
  cognitive: 'Bilişsel',
  social_emotional: 'Sosyal-duygusal',
  self_care: 'Öz bakım',
};

const SPECIALIST_LABELS = {
  teacher: 'Öğretmen',
  psychologist: 'Psikolog',
  doctor: 'Doktor',
  special_education: 'Özel eğitim öğretmeni',
  coach: 'Koç',
};

// FR-M8-06, NFR-03: wording that would make the summary a diagnosis or a
// treatment recommendation. The prompts forbid it; this check makes sure a
// model that ignores the prompt is never shown to the user. \p{L} keeps
// Turkish suffixes inside the word ("teşhisi", "tedavisine").
const FORBIDDEN_PATTERNS = [
  // "ilac" covers "ilacı", where ç turns into c before a vowel.
  /(?<!\p{L})(teşhis|tedavi|ilaç|ilac|reçete|diagnos|treatment|medication|prescri)\p{L}*/iu,
  /(?<!\p{L})tanı(sı|sını|sına|ya|yı|lar|ları)?(?!\p{L})/iu,
  /(?<!\p{L})(bozukluğ|sendrom|otizm|otistik|autis|disorder)\p{L}*/iu,
  /(?<!\p{L})(DEHB|ADHD)(?!\p{L})/u,
];

function containsForbiddenWording(text) {
  return FORBIDDEN_PATTERNS.some((pattern) => pattern.test(text));
}

function addDays(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// Server-local "YYYY-MM-DDTHH:MM", the same form events are stored in.
function localDateTime(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

// Without this the model cannot tell a planned event from one that has
// already taken place, and described next week's events as done.
function eventStatus(row, now) {
  if (row.startsAt > now) return 'planlandı, henüz gerçekleşmedi';
  if (row.endsAt > now) return 'şu anda sürüyor';
  return 'tarihi geçti';
}

function ageOn(birthDate, isoDate) {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [y, m, d] = isoDate.split('-').map(Number);
  const hadBirthday = m > bm || (m === bm && d >= bd);
  return y - by - (hadBirthday ? 0 : 1);
}

// Record text goes into the prompt on one line, without < and >, and with a
// length limit, so a note can neither close the <kayitlar> block nor flood
// the request.
function oneLine(text) {
  const flat = String(text).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  return flat.length > MAX_RECORD_TEXT ? `${flat.slice(0, MAX_RECORD_TEXT)}…` : flat;
}

// Who wrote a record, without names: the prompt never contains a person's
// name, only their role (data minimisation; the child is "çocuk").
function authorLabel(role, specialistType) {
  if (role === 'specialist') return SPECIALIST_LABELS[specialistType] ?? 'Uzman';
  return role === 'parent' ? 'Ebeveyn' : 'Kullanıcı';
}

function createRecordQueries(db) {
  return {
    event: db.prepare(`
      SELECT e.id, e.title, e.starts_at AS startsAt, e.ends_at AS endsAt,
             u.role, u.specialist_type AS specialistType
      FROM events e JOIN users u ON u.id = e.created_by
      WHERE e.child_id = ? AND e.starts_at >= ? AND e.starts_at < ?
      ORDER BY e.starts_at, e.id
    `),
    task: db.prepare(`
      SELECT t.id, t.title, t.description, t.area, t.due_date AS dueDate,
             t.completed_at AS completedAt, u.role, u.specialist_type AS specialistType
      FROM tasks t JOIN users u ON u.id = t.assigned_by
      WHERE t.child_id = ? AND t.due_date >= ? AND t.due_date < ?
      ORDER BY t.due_date, t.id
    `),
    entry: db.prepare(`
      SELECT n.id, n.entry_date AS entryDate, n.body, u.role, u.specialist_type AS specialistType
      FROM entries n JOIN users u ON u.id = n.specialist_id
      WHERE n.child_id = ? AND n.entry_date >= ? AND n.entry_date < ?
      ORDER BY n.entry_date, n.id
    `),
  };
}

const TO_RECORD = {
  event: (row, now) => ({
    sourceId: `event-${row.id}`,
    type: 'event',
    recordId: row.id,
    date: row.startsAt.slice(0, 10),
    label: row.title,
    line:
      `Etkinlik · ${row.startsAt.replace('T', ' ')}–${row.endsAt.slice(11)} · durum: ${eventStatus(row, now)} · ` +
      `"${oneLine(row.title)}" · ekleyen: ${authorLabel(row.role, row.specialistType)}`,
  }),
  task: (row) => ({
    sourceId: `task-${row.id}`,
    type: 'task',
    recordId: row.id,
    date: row.dueDate,
    label: row.title,
    area: row.area,
    completed: row.completedAt !== null,
    line:
      `Görev · son tarih ${row.dueDate} · alan: ${AREA_LABELS[row.area] ?? row.area} · ` +
      `durum: ${row.completedAt ? 'tamamlandı' : 'bekliyor'} · "${oneLine(row.title)}": ${oneLine(row.description)} · ` +
      `atayan: ${authorLabel(row.role, row.specialistType)}`,
  }),
  entry: (row) => ({
    sourceId: `entry-${row.id}`,
    type: 'entry',
    recordId: row.id,
    date: row.entryDate,
    label: `${authorLabel(row.role, row.specialistType)} notu`,
    line: `Uzman notu · ${row.entryDate} · yazan: ${authorLabel(row.role, row.specialistType)} · "${oneLine(row.body)}"`,
  }),
};

function buildInput({ weekStart, weekEnd, today, childAge, records }) {
  return [
    `Bugünün tarihi: ${today}`,
    `Seçilen hafta: ${weekStart} – ${weekEnd}`,
    `Çocuğun yaşı: ${childAge}`,
    'Kayıtlar (her satır bir kayıttır; köşeli parantez içindeki değer kaydın kimliğidir):',
    '<kayitlar>',
    ...records.map((r) => `[${r.sourceId}] ${r.line}`),
    '</kayitlar>',
  ].join('\n');
}

// The model's answer as { summary, sourceIds }. A JSON code fence around it
// is tolerated; anything else is an invalid response.
function parseAnswer(raw) {
  const text = String(raw ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let answer;
  try {
    answer = JSON.parse(text);
  } catch {
    throw AI_ERRORS.invalidResponse();
  }
  const summary = typeof answer?.summary === 'string' ? answer.summary.trim() : '';
  if (!summary || summary.length > MAX_SUMMARY_LENGTH) throw AI_ERRORS.invalidResponse();
  const sourceIds = Array.isArray(answer.sourceIds) ? answer.sourceIds.filter((id) => typeof id === 'string') : [];
  return { summary, sourceIds };
}

// now is injectable so tests can fix "today".
function createSummaryService({ db, provider, now = () => new Date() }) {
  const queries = createRecordQueries(db);

  // weekStart is a Monday (YYYY-MM-DD); relation is 'parent' or 'specialist'.
  async function summarizeWeek({ child, relation, weekStart }) {
    const nextWeek = addDays(weekStart, 7);
    const weekEnd = addDays(weekStart, 6);
    const week = { start: weekStart, end: weekEnd };

    // Events are compared as YYYY-MM-DDTHH:MM, so the Monday string works as
    // the start and the next Monday as the exclusive end.
    const current = now();
    const nowLocal = localDateTime(current);
    const records = READABLE_RECORDS[relation].flatMap((type) =>
      queries[type].all(child.id, weekStart, nextWeek).map((row) => TO_RECORD[type](row, nowLocal))
    );

    const base = { week, role: relation, generatedAt: current.toISOString() };

    if (records.length === 0) {
      return { ...base, aiGenerated: false, provider: null, text: EMPTY_WEEK_TEXT, sources: [] };
    }

    const raw = await provider.generate({
      role: relation,
      systemPrompt: PROMPTS[relation],
      input: buildInput({
        weekStart,
        weekEnd,
        today: nowLocal.slice(0, 10),
        childAge: ageOn(child.birthDate, weekStart),
        records,
      }),
      records,
    });

    const { summary, sourceIds } = parseAnswer(raw);
    if (containsForbiddenWording(summary)) throw AI_ERRORS.unsafeResponse();

    // FR-M8-05: only ids of records that were sent, each once, in the
    // order the model cited them.
    const byId = new Map(records.map((r) => [r.sourceId, r]));
    const sources = [...new Set(sourceIds)]
      .filter((id) => byId.has(id))
      .map((id) => {
        const { sourceId, type, recordId, label, date } = byId.get(id);
        return { id: sourceId, type, recordId, label, date };
      });

    return { ...base, aiGenerated: true, provider: provider.name, text: summary, sources };
  }

  return { summarizeWeek };
}

module.exports = {
  createSummaryService,
  containsForbiddenWording,
  parseAnswer,
  buildInput,
  PROMPTS,
  EMPTY_WEEK_TEXT,
  MAX_SUMMARY_LENGTH,
};
