
const express = require('express');

const {
  allowRelations,
} = require('../middleware/requireChildAccess');

const { sendError } = require('../errors');

const {
  createStatsService,
  getWeekRange,
} = require('../services/stats');

function createStatsRouter({ db }) {
  const router = express.Router({
    mergeParams: true,
  });

  const statsService = createStatsService({ db });

  // GET /api/children/:childId/stats?week=YYYY-MM-DD
  router.get(
    '/',
    allowRelations('parent', 'specialist'),
    (req, res) => {
      const { week } = req.query;

      const range = getWeekRange(week);

      if (!range) {
        return sendError(
          res,
          400,
          'VALIDATION_ERROR',
          'Geçerli bir hafta tarihi giriniz.'
        );
      }

      const statistics =
        statsService.getWeeklyStats(
          req.child.id,
          range
        );

      return res.json(statistics);
    }
  );

  return router;
}

module.exports = { createStatsRouter };
