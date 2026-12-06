const express = require('express');
const { allowRelations } = require('../middleware/requireChildAccess');
const { sendError } = require('../errors');

// M5 specialist observation entries, mounted at
// /api/children/:childId/entries after requireAuth and requireChildAccess.
// Access table (docs/SDD.md):
//   parent             reads all entries of their child
//   linked specialist  creates and reads; edits only their own entries
//   unlinked specialist no access (requireChildAccess answers 403 NO_ACCESS)
//   child              no access (FR-M5-05)

const MAX_BODY_LENGTH = 2000;

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isValidBody(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= MAX_BODY_LENGTH;
}

function formatEntry(row) {
  return {
    id: row.id,
    childId: row.childId,
    entryDate: row.entryDate,
    body: row.body,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    edited: row.updatedAt !== null,
    specialist: {
      id: row.specialistId,
      name: row.specialistName,
      specialistType: row.specialistType,
    },
  };
}

function createEntriesRouter({ db }) {
  const router = express.Router({ mergeParams: true });

  const columns = `
    e.id,
    e.child_id AS childId,
    e.entry_date AS entryDate,
    e.body,
    e.created_at AS createdAt,
    e.updated_at AS updatedAt,
    u.id AS specialistId,
    u.name AS specialistName,
    u.specialist_type AS specialistType
  `;

  // Newest observation first; entries written on the same date keep the
  // order in which they were added.
  const listEntries = db.prepare(`
    SELECT ${columns}
    FROM entries e
    JOIN users u ON u.id = e.specialist_id
    WHERE e.child_id = ?
    ORDER BY e.entry_date DESC, e.id DESC
  `);

  const findEntry = db.prepare(`
    SELECT ${columns}
    FROM entries e
    JOIN users u ON u.id = e.specialist_id
    WHERE e.id = ? AND e.child_id = ?
  `);

  const insertEntry = db.prepare(
    'INSERT INTO entries (child_id, specialist_id, entry_date, body) VALUES (?, ?, ?, ?)'
  );

  const updateEntry = db.prepare(`
    UPDATE entries
    SET entry_date = ?, body = ?, updated_at = datetime('now')
    WHERE id = ? AND child_id = ?
  `);

  // FR-M5-05, FR-M5-06: GET /api/children/:childId/entries
  router.get('/', allowRelations('parent', 'specialist'), (req, res) => {
    res.json({ entries: listEntries.all(req.child.id).map(formatEntry) });
  });

  // FR-M5-01, FR-M5-02: POST /api/children/:childId/entries
  router.post('/', allowRelations('specialist'), (req, res) => {
    const { entryDate, body } = req.body || {};

    if (!isValidDate(entryDate) || !isValidBody(body)) {
      return sendError(
        res,
        400,
        'VALIDATION_ERROR',
        `Geçerli bir tarih ve en fazla ${MAX_BODY_LENGTH} karakterlik not metni zorunludur.`
      );
    }

    const result = insertEntry.run(req.child.id, req.user.id, entryDate, body.trim());
    const entry = findEntry.get(result.lastInsertRowid, req.child.id);
    return res.status(201).json(formatEntry(entry));
  });

  // FR-M5-03, FR-M5-04: PATCH /api/children/:childId/entries/:entryId
  // Accepts entryDate, body or both. Only the specialist who wrote the entry
  // may edit it; requireChildAccess has already checked that they are still
  // linked to the child.
  router.patch('/:entryId', allowRelations('specialist'), (req, res) => {
    const entryId = Number(req.params.entryId);
    const existing =
      Number.isSafeInteger(entryId) && entryId > 0 ? findEntry.get(entryId, req.child.id) : undefined;

    if (!existing) {
      return sendError(res, 404, 'ENTRY_NOT_FOUND', 'Not bulunamadı.');
    }

    if (existing.specialistId !== req.user.id) {
      return sendError(res, 403, 'FORBIDDEN', 'Sadece kendi yazdığınız notları düzenleyebilirsiniz.');
    }

    const { entryDate, body } = req.body || {};
    const hasDate = entryDate !== undefined;
    const hasBody = body !== undefined;

    if ((!hasDate && !hasBody) || (hasDate && !isValidDate(entryDate)) || (hasBody && !isValidBody(body))) {
      return sendError(
        res,
        400,
        'VALIDATION_ERROR',
        `Geçerli bir tarih veya en fazla ${MAX_BODY_LENGTH} karakterlik not metni giriniz.`
      );
    }

    updateEntry.run(
      hasDate ? entryDate : existing.entryDate,
      hasBody ? body.trim() : existing.body,
      entryId,
      req.child.id
    );

    return res.json(formatEntry(findEntry.get(entryId, req.child.id)));
  });

  return router;
}

module.exports = { createEntriesRouter, MAX_BODY_LENGTH };
