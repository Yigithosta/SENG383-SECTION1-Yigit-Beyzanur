const express = require('express');
const { allowRelations } = require('../middleware/requireChildAccess');
const { sendError } = require('../errors');
const { AiError } = require('../ai/errors');
const { createSummaryService } = require('../ai/summary');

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

function createSummariesRouter({ db, aiProvider }) {
  const router = express.Router({ mergeParams: true });
  const service = createSummaryService({ db, provider: aiProvider });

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

  return router;
}

module.exports = { createSummariesRouter };
