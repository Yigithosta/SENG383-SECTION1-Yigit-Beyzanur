const request = require('supertest');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createApp } = require('../src/app');

const {
  TEST_JWT_SECRET,
  openSeededDb,
  loginAs,
} = require('./helpers');

describe('M6 documents API', () => {
  let db;
  let app;
  let childId;
  let uploadDir;
  let endpoint;

  const tokens = {};

  const pdf = Buffer.from(
    '%PDF-1.4\nSynthetic test document\n%%EOF'
  );

  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW1sAAAAASUVORK5CYII=',
    'base64'
  );

  beforeAll(async () => {
    uploadDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'm6-documents-')
    );

    db = openSeededDb();

    app = createApp({
      db,
      jwtSecret: TEST_JWT_SECRET,
      uploadDir,
    });

    childId = db.prepare(
      'SELECT id FROM children'
    ).get().id;

    endpoint = `/api/children/${childId}/documents`;

    for (const who of [
      'parent',
      'teacher',
      'psychologist',
      'child',
      'doctor',
    ]) {
      tokens[who] = await loginAs(
        app,
        `${who}@demo.test`
      );
    }
  }, 30000);

  beforeEach(() => {
    db.prepare('DELETE FROM documents').run();

    for (const file of fs.readdirSync(uploadDir)) {
      fs.rmSync(path.join(uploadDir, file), {
        force: true,
      });
    }
  });

  afterAll(() => {
    if (db) db.close();

    if (uploadDir) {
      fs.rmSync(uploadDir, {
        recursive: true,
        force: true,
      });
    }
  });

  function upload(
    who,
    content = pdf,
    filename = 'report.pdf',
    contentType = 'application/pdf'
  ) {
    return request(app)
      .post(endpoint)
      .set('Authorization', `Bearer ${tokens[who]}`)
      .attach('file', content, {
        filename,
        contentType,
      });
  }

  function list(who) {
    return request(app)
      .get(endpoint)
      .set('Authorization', `Bearer ${tokens[who]}`);
  }

  function download(who, documentId) {
    return request(app)
      .get(`${endpoint}/${documentId}/download`)
      .set('Authorization', `Bearer ${tokens[who]}`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks = [];

        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => {
          callback(null, Buffer.concat(chunks));
        });
        res.on('error', callback);
      });
  }

  it('allows a parent to upload a PDF', async () => {
    const res = await upload('parent');

    expect(res.status).toBe(201);
    expect(res.body.childId).toBe(childId);
    expect(res.body.originalName).toBe('report.pdf');
    expect(res.body.mimeType).toBe('application/pdf');
    expect(res.body.sizeBytes).toBe(pdf.length);
    expect(res.body.uploadedBy.name).toBeTruthy();
    expect(res.body.createdAt).toBeTruthy();

    expect(fs.readdirSync(uploadDir)).toHaveLength(1);
  });

  it('allows a linked specialist to upload a PNG', async () => {
    const res = await upload(
      'teacher',
      png,
      'image.png',
      'image/png'
    );

    expect(res.status).toBe(201);
    expect(res.body.mimeType).toBe('image/png');
  });

  it('returns an empty list when no documents exist', async () => {
    const res = await list('parent');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('allows a parent to list documents', async () => {
    const created = await upload('parent');
    expect(created.status).toBe(201);

    const res = await list('parent');

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].originalName).toBe('report.pdf');
    expect(res.body[0].storagePath).toBeUndefined();
  });

  it('allows linked specialists to see shared documents', async () => {
    const created = await upload('parent');
    expect(created.status).toBe(201);

    const res = await list('teacher');

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  it.each(['parent', 'teacher'])(
    'allows %s to download a document',
    async who => {
      const created = await upload('parent');

      expect(created.status).toBe(201);

      const res = await download(
        who,
        created.body.id
      );

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain(
        'application/pdf'
      );
      expect(res.headers['content-disposition']).toContain(
        'report.pdf'
      );
      expect(res.body.equals(pdf)).toBe(true);
    }
  );

  it.each(['child', 'doctor'])(
    'rejects uploads by %s',
    async who => {
      const res = await upload(who);

      expect(res.status).toBe(403);
      expect(fs.readdirSync(uploadDir)).toHaveLength(0);
    }
  );

  it.each(['child', 'doctor'])(
    'rejects document listing by %s',
    async who => {
      const res = await list(who);

      expect(res.status).toBe(403);
    }
  );

  it.each(['child', 'doctor'])(
    'rejects downloads by %s',
    async who => {
      const created = await upload('parent');

      expect(created.status).toBe(201);

      const res = await download(
        who,
        created.body.id
      );

      expect(res.status).toBe(403);
    }
  );

  it('rejects unsupported file types', async () => {
    const res = await upload(
      'parent',
      Buffer.from('Plain text'),
      'invalid.txt',
      'text/plain'
    );

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_FILE');
    expect(res.body.error.message).toBe('Yalnızca PDF, PNG ve JPEG dosyaları yüklenebilir.');
  });

  it('rejects a fake PDF', async () => {
    const res = await upload(
      'parent',
      Buffer.from('Not a PDF'),
      'fake.pdf',
      'application/pdf'
    );

    expect(res.status).toBe(400);
  });

  it('rejects requests without a file', async () => {
    const res = await request(app)
      .post(endpoint)
      .set('Authorization', `Bearer ${tokens.parent}`)
      .field('title', 'Missing document');

    expect(res.status).toBe(400);
  });

  it('rejects files larger than 10 MB', async () => {
    const oversized = Buffer.alloc(
      10 * 1024 * 1024 + 1
    );

    oversized.write('%PDF-');

    const res = await upload(
      'parent',
      oversized,
      'large.pdf'
    );

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
    expect(res.body.error.message).toBe('Dosya boyutu en fazla 10 MB olabilir.');
  });

  it('returns 404 for an unknown document', async () => {
    const res = await download('parent', 999999);

    expect(res.status).toBe(404);
  });

  it('requires authentication', async () => {
    const res = await request(app).get(endpoint);

    expect(res.status).toBe(401);
  });

  it('does not overwrite files with identical names', async () => {
    const first = await upload('parent');
    const second = await upload('parent');

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.id).not.toBe(second.body.id);
    expect(fs.readdirSync(uploadDir)).toHaveLength(2);
  });

  it('denies access after a specialist is unlinked', async () => {
    const created = await upload('parent');

    expect(created.status).toBe(201);

    const teacher = db.prepare(
      'SELECT id FROM users WHERE email = ?'
    ).get('teacher@demo.test');

    db.prepare(`
      DELETE FROM child_specialists
      WHERE child_id = ? AND specialist_id = ?
    `).run(childId, teacher.id);

    try {
      const listRes = await list('teacher');
      expect(listRes.status).toBe(403);

      const downloadRes = await download(
        'teacher',
        created.body.id
      );

      expect(downloadRes.status).toBe(403);

      const uploadRes = await upload('teacher');
      expect(uploadRes.status).toBe(403);
    } finally {
      db.prepare(`
        INSERT INTO child_specialists (
          child_id, specialist_id
        ) VALUES (?, ?)
      `).run(childId, teacher.id);
    }
  });
});
