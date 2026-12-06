
const AREAS = [
  'language',
  'motor',
  'cognitive',
  'social_emotional',
  'self_care',
];

function isValidDate(value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function getWeekRange(week) {
  if (!isValidDate(week)) {
    return null;
  }

  const monday = new Date(`${week}T00:00:00Z`);

  const weekday = (monday.getUTCDay() + 6) % 7;

  monday.setUTCDate(
    monday.getUTCDate() - weekday
  );

  const sunday = new Date(monday);

  sunday.setUTCDate(
    sunday.getUTCDate() + 6
  );

  const nextMonday = new Date(monday);

  nextMonday.setUTCDate(
    nextMonday.getUTCDate() + 7
  );

  const weekStart = monday.toISOString().slice(0, 10);
  const weekEnd = sunday.toISOString().slice(0, 10);
  const endExclusive = nextMonday.toISOString().slice(0, 10);

  if (
    !isValidDate(weekStart) ||
    !isValidDate(weekEnd) ||
    !isValidDate(endExclusive)
  ) {
    return null;
  }

  return {
    weekStart,
    weekEnd,
    endExclusive,
  };
}

function completionRate(completed, total) {
  if (total === 0) {
    return null;
  }

  return Math.round(
    (completed / total) * 10000
  ) / 100;
}

function createStatsService({ db }) {
  const weeklyCounts = db.prepare(`
    SELECT
      area,
      COUNT(*) AS total,
      SUM(
        CASE
          WHEN completed_at IS NOT NULL THEN 1
          ELSE 0
        END
      ) AS completed
    FROM tasks
    WHERE child_id = ?
      AND due_date >= ?
      AND due_date < ?
    GROUP BY area
  `);

  function getWeeklyStats(childId, range) {
    const {
      weekStart,
      weekEnd,
      endExclusive,
    } = range;

    const rows = weeklyCounts.all(
      childId,
      weekStart,
      endExclusive
    );

    const countsByArea = new Map(
      rows.map((row) => [row.area, row])
    );

    const byArea = AREAS.map((area) => {
      const row = countsByArea.get(area);

      const total = row?.total ?? 0;
      const completed = row?.completed ?? 0;

      return {
        area,
        total,
        completed,
        pending: total - completed,
        completionRate: completionRate(
          completed,
          total
        ),
      };
    });

    const total = byArea.reduce(
      (sum, area) => sum + area.total,
      0
    );

    const completed = byArea.reduce(
      (sum, area) => sum + area.completed,
      0
    );

    return {
      childId,
      weekStart,
      weekEnd,
      hasTasks: total > 0,
      overall: {
        total,
        completed,
        pending: total - completed,
        completionRate: completionRate(
          completed,
          total
        ),
      },
      byArea,
    };
  }

  return { getWeeklyStats };
}

module.exports = {
  createStatsService,
  getWeekRange,
  completionRate,
};
