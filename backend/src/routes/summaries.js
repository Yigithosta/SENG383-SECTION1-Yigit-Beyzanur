const express = require('express');
const { allowRelations } = require('../middleware/requireChildAccess');
const { sendError } = require('../errors');
const { AiError } = require('../ai/errors');
const { createSummaryService, MAX_SUMMARY_LENGTH } = require('../ai/summary');

// M8, mounted at /api/children/:childId/summaries after requireAuth and
// requireChildAccess. The parent gets the parent prompt and a linked
// specialist the specialist prompt (FR-M8-02); the child has no access.

function isMonday(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d && date.getUTCDay() === 1
  );
}

const FEEDBACK_RATINGS = ['helpful', 'incorrect'];
const MAX_FEEDBACK_NOTE = 500;

function createSummariesRouter({ db, aiProvider }) {
  const router = express.Router({ mergeParams: true });
  const service = createSummaryService({ db, provider: aiProvider });
  const insertFeedback = db.prepare(
    `INSERT INTO summary_feedback (child_id, user_id, week_start, rating, note, summary_text)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const findFeedback = db.prepare(
    `SELECT id, week_start AS week, rating, note, created_at AS createdAt
     FROM summary_feedback WHERE id = ?`
  );

  // FR-M8-01: POST /api/children/:childId/summaries { "week": "YYYY-MM-DD" }
  router.post('/', allowRelations('parent', 'specialist'), async (req, res, next) => {
    const { week } = req.body || {};
    if (!isMonday(week)) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Hafta, pazartesi gününe denk gelen YYYY-AA-GG biçiminde bir tarih olmalıdır.');
    }

    try {
      const summary = await service.summarizeWeek({
        child: req.child,
        relation: req.childRelation,
        weekStart: week,
      });
      return res.json({ summary });
    } catch (err) {
      if (err instanceof AiError) return sendError(res, err.status, err.code, err.message);
      return next(err);
    }
  });

  // Appendix A.2: POST /api/children/:childId/summaries/feedback
  // { "week": "YYYY-MM-DD", "rating": "helpful" | "incorrect", "summaryText": "...", "note"?: "..." }
  // Every press is kept, so a regenerated summary can be rated again.
  router.post('/feedback', allowRelations('parent', 'specialist'), (req, res) => {
    const { week, rating, summaryText, note } = req.body || {};
    if (!isMonday(week)) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Hafta, pazartesi gününe denk gelen YYYY-AA-GG biçiminde bir tarih olmalıdır.');
    }
    if (!FEEDBACK_RATINGS.includes(rating)) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Değerlendirme "helpful" ya da "incorrect" olmalıdır.');
    }
    if (typeof summaryText !== 'string' || !summaryText.trim() || summaryText.length > MAX_SUMMARY_LENGTH) {
      return sendError(res, 400, 'VALIDATION_ERROR', `Değerlendirilen özet metni 1–${MAX_SUMMARY_LENGTH} karakter olmalıdır.`);
    }
    if (note !== undefined && note !== null && (typeof note !== 'string' || note.length > MAX_FEEDBACK_NOTE)) {
      return sendError(res, 400, 'VALIDATION_ERROR', `Not en fazla ${MAX_FEEDBACK_NOTE} karakter olabilir.`);
    }

    const cleanNote = typeof note === 'string' && note.trim() ? note.trim() : null;
    const { lastInsertRowid } = insertFeedback.run(req.child.id, req.user.id, week, rating, cleanNote, summaryText);
    const row = findFeedback.get(lastInsertRowid);
    return res.status(201).json({ feedback: row });
  });

  return router;
}

module.exports = { createSummariesRouter };
