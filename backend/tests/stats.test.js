
const request = require('supertest');

const {
  createTestApp,
  openSeededDb,
  loginAs,
} = require('./helpers');

describe('SCRUM-55 Weekly Statistics API (M7)', () => {
  let db;
  let app;
  let childId;
  let parentId;
  let base;

  const tokens = {};

  const WEEK = '2026-12-02';

  const AREAS = [
    'language',
    'motor',
    'cognitive',
    'social_emotional',
    'self_care',
  ];

  beforeAll(async () => {
    db = openSeededDb();
    app = createTestApp(db);

    const child = db.prepare(
      'SELECT id, parent_id FROM children LIMIT 1'
    ).get();

    childId = child.id;
    parentId = child.parent_id;

    base = `/api/children/${childId}/stats`;

    for (const who of [
      'parent',
      'child',
      'teacher',
      'doctor',
    ]) {
      tokens[who] = await loginAs(
        app,
        `${who}@demo.test`
      );
    }
  });

  beforeEach(() => {
    db.prepare('DELETE FROM tasks').run();
  });

  afterAll(() => {
    db.close();
  });

  function as(who, path = `${base}?week=${WEEK}`) {
    return request(app)
      .get(path)
      .set(
        'Authorization',
        `Bearer ${tokens[who]}`
      );
  }

  function addTask({
    area = 'language',
    dueDate = WEEK,
    completed = false,
    targetChildId = childId,
  } = {}) {
    const result = db.prepare(`
      INSERT INTO tasks (
        child_id,
        assigned_by,
        title,
        description,
        area,
        due_date,
        completed_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      targetChildId,
      parentId,
      'Synthetic test task',
      'Synthetic test description',
      area,
      dueDate,
      completed ? '2026-12-03 10:00:00' : null
    );

    return result.lastInsertRowid;
  }

  it('allows the parent to read weekly statistics', async () => {
    const res = await as('parent');

    expect(res.status).toBe(200);
    expect(res.body.childId).toBe(childId);
  });

  it('allows a linked specialist to read statistics', async () => {
    const res = await as('teacher');

    expect(res.status).toBe(200);
  });

  it('rejects requests without authentication', async () => {
    const res = await request(app)
      .get(`${base}?week=${WEEK}`);

    expect(res.status).toBe(401);
  });

  it('rejects an invalid token', async () => {
    const res = await request(app)
      .get(`${base}?week=${WEEK}`)
      .set('Authorization', 'Bearer invalid-token');

    expect(res.status).toBe(401);
  });

  it('blocks the child from reading statistics', async () => {
    const res = await as('child');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('blocks an unlinked specialist', async () => {
    const res = await as('doctor');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NO_ACCESS');
  });

  it('returns 404 for an unknown child', async () => {
    const res = await as(
      'parent',
      `/api/children/999999/stats?week=${WEEK}`
    );

    expect(res.status).toBe(404);
  });

  it('normalizes the selected date to Monday-Sunday', async () => {
    const res = await as('parent');

    expect(res.status).toBe(200);
    expect(res.body.weekStart).toBe('2026-11-30');
    expect(res.body.weekEnd).toBe('2026-12-06');
  });

  it('includes Monday and Sunday but excludes adjacent weeks', async () => {
    addTask({
      dueDate: '2026-11-29',
      completed: true,
    });

    addTask({
      dueDate: '2026-11-30',
      completed: true,
    });

    addTask({
      dueDate: '2026-12-06',
      completed: false,
    });

    addTask({
      dueDate: '2026-12-07',
      completed: true,
    });

    const res = await as('parent');

    expect(res.status).toBe(200);

    expect(res.body.overall).toEqual({
      total: 2,
      completed: 1,
      pending: 1,
      completionRate: 50,
    });
  });

  it('calculates the overall completion rate', async () => {
    addTask({ completed: true });
    addTask({ completed: true });
    addTask({ completed: false });

    const res = await as('parent');

    expect(res.status).toBe(200);
    expect(res.body.hasTasks).toBe(true);

    expect(res.body.overall).toEqual({
      total: 3,
      completed: 2,
      pending: 1,
      completionRate: 66.67,
    });
  });

  it('calculates rates separately for each development area', async () => {
    addTask({
      area: 'language',
      completed: true,
    });

    addTask({
      area: 'language',
      completed: false,
    });

    addTask({
      area: 'motor',
      completed: true,
    });

    const res = await as('parent');

    expect(res.status).toBe(200);

    const areas = Object.fromEntries(
      res.body.byArea.map((item) => [
        item.area,
        item,
      ])
    );

    expect(areas.language).toMatchObject({
      total: 2,
      completed: 1,
      pending: 1,
      completionRate: 50,
    });

    expect(areas.motor).toMatchObject({
      total: 1,
      completed: 1,
      pending: 0,
      completionRate: 100,
    });

    expect(areas.cognitive).toMatchObject({
      total: 0,
      completed: 0,
      pending: 0,
      completionRate: null,
    });

    expect(res.body.overall.completionRate)
      .toBe(66.67);
  });

  it('returns all five development areas', async () => {
    const res = await as('parent');

    expect(res.status).toBe(200);

    expect(
      res.body.byArea.map((item) => item.area)
    ).toEqual(AREAS);
  });

  it('returns null rates for an empty week', async () => {
    const res = await as('parent');

    expect(res.status).toBe(200);
    expect(res.body.hasTasks).toBe(false);

    expect(res.body.overall).toEqual({
      total: 0,
      completed: 0,
      pending: 0,
      completionRate: null,
    });

    for (const area of res.body.byArea) {
      expect(area.total).toBe(0);
      expect(area.completed).toBe(0);
      expect(area.completionRate).toBeNull();
    }
  });

  it('returns zero percent when all tasks are pending', async () => {
    addTask({ completed: false });
    addTask({ completed: false });

    const res = await as('parent');

    expect(res.status).toBe(200);
    expect(res.body.hasTasks).toBe(true);

    expect(res.body.overall).toEqual({
      total: 2,
      completed: 0,
      pending: 2,
      completionRate: 0,
    });
  });

  it('returns 100 percent when all tasks are completed', async () => {
    addTask({ completed: true });
    addTask({ completed: true });

    const res = await as('parent');

    expect(res.status).toBe(200);

    expect(res.body.overall).toEqual({
      total: 2,
      completed: 2,
      pending: 0,
      completionRate: 100,
    });
  });

  it('handles weeks crossing a year boundary', async () => {
    const res = await as(
      'parent',
      `${base}?week=2027-01-01`
    );

    expect(res.status).toBe(200);
    expect(res.body.weekStart).toBe('2026-12-28');
    expect(res.body.weekEnd).toBe('2027-01-03');
  });

  it('accepts a valid leap-year date', async () => {
    const res = await as(
      'parent',
      `${base}?week=2028-02-29`
    );

    expect(res.status).toBe(200);
    expect(res.body.weekStart).toBe('2028-02-28');
    expect(res.body.weekEnd).toBe('2028-03-05');
  });

  it.each([
    '2026-02-30',
    '2026-02-29',
    '2026-13-01',
    '2026-00-01',
    '02/12/2026',
    'invalid',
    '',
    '2026-12-02T10:00:00',
    '9999-12-31',
  ])('rejects invalid week "%s"', async (week) => {
    const res = await as(
      'parent',
      `${base}?week=${encodeURIComponent(week)}`
    );

    expect(res.status).toBe(400);
    expect(res.body.error.code)
      .toBe('VALIDATION_ERROR');
  });

  it('rejects a missing week parameter', async () => {
    const res = await as('parent', base);

    expect(res.status).toBe(400);
    expect(res.body.error.code)
      .toBe('VALIDATION_ERROR');
  });

  it('rejects duplicate week parameters', async () => {
    const res = await as(
      'parent',
      `${base}?week=2026-12-02&week=2026-12-03`
    );

    expect(res.status).toBe(400);
    expect(res.body.error.code)
      .toBe('VALIDATION_ERROR');
  });

  it('does not include another child tasks', async () => {
    const result = db.prepare(`
      INSERT INTO children (
        parent_id,
        name,
        birth_date
      )
      VALUES (?, ?, ?)
    `).run(
      parentId,
      'Synthetic second child',
      '2019-01-01'
    );

    addTask({
      completed: true,
      targetChildId: result.lastInsertRowid,
    });

    addTask({
      completed: false,
      targetChildId: childId,
    });

    const res = await as('parent');

    expect(res.status).toBe(200);

    expect(res.body.overall).toEqual({
      total: 1,
      completed: 0,
      pending: 1,
      completionRate: 0,
    });
  });

  it('updates statistics after the child completes a task', async () => {
    const taskId = addTask({
      completed: false,
    });

    const before = await as('parent');

    expect(before.body.overall.completionRate)
      .toBe(0);

    const completed = await request(app)
      .patch(
        `/api/children/${childId}/tasks/${taskId}/complete`
      )
      .set(
        'Authorization',
        `Bearer ${tokens.child}`
      );

    expect(completed.status).toBe(200);

    const after = await as('parent');

    expect(after.status).toBe(200);

    expect(after.body.overall).toEqual({
      total: 1,
      completed: 1,
      pending: 0,
      completionRate: 100,
    });
  });
});
