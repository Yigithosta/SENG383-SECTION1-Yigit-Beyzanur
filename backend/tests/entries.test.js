const request = require('supertest');
const { createTestApp, openSeededDb, loginAs } = require('./helpers');
const { MAX_BODY_LENGTH } = require('../src/routes/entries');

// M5 – FR-M5-01 to FR-M5-06 and the access table in docs/SDD.md.
describe('M5 specialist entries API', () => {
  let db;
  let app;
  let childId;
  const tokens = {};

  beforeAll(async () => {
    db = openSeededDb();
    app = createTestApp(db);
    childId = db.prepare('SELECT id FROM children').get().id;

    for (const who of ['parent', 'child', 'teacher', 'psychologist', 'doctor']) {
      tokens[who] = await loginAs(app, `${who}@demo.test`);
    }
  });

  afterAll(() => {
    db.close();
  });

  const send = (method, path, who, body) => {
    const req = request(app)[method](path).set('Authorization', `Bearer ${tokens[who]}`);
    return body === undefined ? req : req.send(body);
  };
  const entriesPath = () => `/api/children/${childId}/entries`;
  const entryPath = (id) => `${entriesPath()}/${id}`;
  const newEntry = { entryDate: '2026-11-26', body: '  Bugün sayıları 20\'ye kadar saydı.  ' };

  // Creates an entry as the given specialist and returns its id.
  async function createEntry(who, body = newEntry) {
    const res = await send('post', entriesPath(), who, body);
    expect(res.status).toBe(201);
    return res.body.id;
  }

  describe('creating (FR-M5-01, FR-M5-02)', () => {
    it('lets a linked specialist add a dated entry', async () => {
      const res = await send('post', entriesPath(), 'teacher', newEntry);

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        childId,
        entryDate: '2026-11-26',
        body: "Bugün sayıları 20'ye kadar saydı.",
        updatedAt: null,
        edited: false,
        specialist: { name: 'Selin Öğretmen', specialistType: 'teacher' },
      });
      expect(res.body.createdAt).toEqual(expect.any(String));
    });

    it.each(['parent', 'child'])('does not let the %s add an entry', async (who) => {
      const res = await send('post', entriesPath(), who, newEntry);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('does not let an unlinked specialist add an entry', async () => {
      const res = await send('post', entriesPath(), 'doctor', newEntry);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('NO_ACCESS');
    });

    it.each([
      ['a missing date', { body: 'Not' }],
      ['an impossible date', { entryDate: '2026-02-30', body: 'Not' }],
      ['a date in another format', { entryDate: '26.11.2026', body: 'Not' }],
      ['a missing body', { entryDate: '2026-11-26' }],
      ['a blank body', { entryDate: '2026-11-26', body: '   ' }],
      ['a body that is not text', { entryDate: '2026-11-26', body: 42 }],
      ['a body that is too long', { entryDate: '2026-11-26', body: 'a'.repeat(MAX_BODY_LENGTH + 1) }],
    ])('rejects %s', async (_case, body) => {
      const res = await send('post', entriesPath(), 'teacher', body);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('accepts a body of exactly the maximum length', async () => {
      const res = await send('post', entriesPath(), 'teacher', {
        entryDate: '2026-11-26',
        body: 'a'.repeat(MAX_BODY_LENGTH),
      });

      expect(res.status).toBe(201);
    });
  });

  describe('reading (FR-M5-05, FR-M5-06)', () => {
    it('shows the parent every entry of their child, newest date first', async () => {
      const res = await send('get', entriesPath(), 'parent');

      expect(res.status).toBe(200);
      const authors = new Set(res.body.entries.map((e) => e.specialist.name));
      expect(authors).toEqual(new Set(['Selin Öğretmen', 'Murat Psikolog']));

      const dates = res.body.entries.map((e) => e.entryDate);
      expect(dates).toEqual([...dates].sort().reverse());
    });

    it('shows a linked specialist the entries of other specialists too', async () => {
      const res = await send('get', entriesPath(), 'psychologist');

      expect(res.status).toBe(200);
      expect(res.body.entries.some((e) => e.specialist.name === 'Selin Öğretmen')).toBe(true);
    });

    it('marks the edited seed entry as edited', async () => {
      const res = await send('get', entriesPath(), 'parent');
      const edited = res.body.entries.find((e) => e.entryDate === '2026-11-24');

      expect(edited.edited).toBe(true);
      expect(edited.updatedAt).toBe('2026-11-25 09:30:00');
    });

    it('does not show entries to the child', async () => {
      const res = await send('get', entriesPath(), 'child');

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('does not show entries to an unlinked specialist', async () => {
      const res = await send('get', entriesPath(), 'doctor');

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('NO_ACCESS');
    });

    it('requires a login', async () => {
      const res = await request(app).get(entriesPath());

      expect(res.status).toBe(401);
    });
  });

  describe('editing (FR-M5-03, FR-M5-04)', () => {
    it('lets the author change the text and marks the entry as edited', async () => {
      const id = await createEntry('teacher');

      const res = await send('patch', entryPath(id), 'teacher', { body: ' Düzeltilmiş not. ' });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id,
        body: 'Düzeltilmiş not.',
        entryDate: newEntry.entryDate,
        edited: true,
      });
      expect(res.body.updatedAt).toEqual(expect.any(String));
    });

    it('lets the author change only the date', async () => {
      const id = await createEntry('teacher');

      const res = await send('patch', entryPath(id), 'teacher', { entryDate: '2026-11-25' });

      expect(res.status).toBe(200);
      expect(res.body.entryDate).toBe('2026-11-25');
      expect(res.body.body).toBe("Bugün sayıları 20'ye kadar saydı.");
      expect(res.body.edited).toBe(true);
    });

    it('shows the edited mark to the parent as well', async () => {
      const id = await createEntry('teacher');
      await send('patch', entryPath(id), 'teacher', { body: 'Yeni metin' });

      const res = await send('get', entriesPath(), 'parent');

      expect(res.body.entries.find((e) => e.id === id).edited).toBe(true);
    });

    it('does not let another linked specialist edit the entry', async () => {
      const id = await createEntry('teacher');

      const res = await send('patch', entryPath(id), 'psychologist', { body: 'Başkasının notu' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      const stored = db.prepare('SELECT body, updated_at FROM entries WHERE id = ?').get(id);
      expect(stored).toEqual({ body: "Bugün sayıları 20'ye kadar saydı.", updated_at: null });
    });

    it.each(['parent', 'child'])('does not let the %s edit an entry', async (who) => {
      const id = await createEntry('teacher');

      const res = await send('patch', entryPath(id), who, { body: 'Değişti' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it.each([
      ['no fields', {}],
      ['an impossible date', { entryDate: '2026-13-01' }],
      ['a blank body', { body: '' }],
      ['a valid body with an invalid date', { body: 'Not', entryDate: 'yarın' }],
    ])('rejects an edit with %s', async (_case, body) => {
      const id = await createEntry('teacher');

      const res = await send('patch', entryPath(id), 'teacher', body);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it.each(['999999', 'abc', '0'])('answers 404 for entry id %s', async (id) => {
      const res = await send('patch', entryPath(id), 'teacher', { body: 'Not' });

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('ENTRY_NOT_FOUND');
    });

    it("answers 404 for an entry of another child, so ids of other children's entries are not revealed", async () => {
      const id = await createEntry('teacher');
      const parentId = db.prepare("SELECT id FROM users WHERE email = 'parent@demo.test'").get().id;
      const teacherId = db.prepare("SELECT id FROM users WHERE email = 'teacher@demo.test'").get().id;
      const otherChildId = db
        .prepare("INSERT INTO children (parent_id, name, birth_date) VALUES (?, 'Deniz Kardeş', '2020-01-01')")
        .run(parentId).lastInsertRowid;
      db.prepare('INSERT INTO child_specialists (child_id, specialist_id) VALUES (?, ?)').run(otherChildId, teacherId);

      const res = await send('patch', `/api/children/${otherChildId}/entries/${id}`, 'teacher', { body: 'Not' });

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('ENTRY_NOT_FOUND');
    });

    // Runs last in this file: it removes the teacher's link to the child.
    it('stops the author from editing once they are no longer linked to the child', async () => {
      const id = await createEntry('teacher');
      const teacherId = db.prepare("SELECT id FROM users WHERE email = 'teacher@demo.test'").get().id;

      const unlink = await send('delete', `/api/children/${childId}/specialists/${teacherId}`, 'parent');
      expect(unlink.status).toBe(204);

      const res = await send('patch', entryPath(id), 'teacher', { body: 'Bağlantı yokken' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('NO_ACCESS');
    });
  });
});
