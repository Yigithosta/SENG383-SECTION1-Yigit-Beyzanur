
const express = require('express');
const { createAuthRouter } = require('./routes/auth');
const { createRequireAuth } = require('./middleware/requireAuth');
const { createRequireChildAccess } = require('./middleware/requireChildAccess');
const { createChildrenListRouter, createChildProfileRouter } = require('./routes/children');
const { createTasksRouter } = require('./routes/tasks');
const { createSpecialistsRouter } = require('./routes/specialists');
const { createEventsRouter } = require('./routes/events');
const { createEntriesRouter } = require('./routes/entries');
const { createDocumentsRouter } = require('./routes/documents');
const { createStatsRouter } = require('./routes/stats');
const { createSummariesRouter } = require('./routes/summaries');
const { createMockProvider } = require('./ai/providers/mock');
const { sendError } = require('./errors');

// Dependencies are injected so tests can use their own JWT secret,
// upload directory and AI provider.
// Without an aiProvider, the mock is used (NFR-04).
function createApp({
  db,
  jwtSecret,
  uploadDir,
  aiProvider = createMockProvider(),
}) {
  if (!jwtSecret) {
    throw new Error('createApp needs a jwtSecret (JWT_SECRET in backend/.env).');
  }

  const app = express();
  app.use(express.json());

  // Module routers that need a logged-in user receive this middleware.
  const requireAuth = createRequireAuth({ db, jwtSecret });

  app.get('/api/health', (req, res) => {
    db.prepare('SELECT 1').get();
    res.json({ status: 'ok', database: 'ok' });
  });

  app.use('/api/auth', createAuthRouter({ db, jwtSecret, requireAuth }));

  app.use('/api/children', createChildrenListRouter({ db, requireAuth }));

  // Everything under /api/children/:childId passes requireAuth and
  // requireChildAccess first, so req.user, req.child and req.childRelation
  // are always set. Narrow each route with allowRelations(...) from
  // the SDD access table.
  const childScope = express.Router({ mergeParams: true });
  childScope.use('/specialists', createSpecialistsRouter({ db }));
  childScope.use('/events', createEventsRouter({ db }));
  childScope.use('/tasks', createTasksRouter({ db }));
  childScope.use('/entries', createEntriesRouter({ db }));
  childScope.use('/documents', createDocumentsRouter({ db, uploadDir }));
  childScope.use('/stats', createStatsRouter({ db }));
  childScope.use('/summaries', createSummariesRouter({ db, aiProvider }));
  childScope.use('/', createChildProfileRouter());

  app.use(
    '/api/children/:childId',
    requireAuth,
    createRequireChildAccess({ db }),
    childScope
  );

  // Unknown /api paths get a JSON 404 instead of Express's HTML page.
  app.use('/api', (req, res) =>
    sendError(res, 404, 'NOT_FOUND', 'İstenen kaynak bulunamadı.')
  );

  // Express recognises an error handler by its four parameters.
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err.type === 'entity.parse.failed') {
      return sendError(res, 400, 'INVALID_JSON', 'İstek gövdesi geçerli JSON değil.');
    }
    console.error(err);
    return sendError(res, 500, 'INTERNAL_ERROR', 'Beklenmeyen bir hata oluştu.');
  });

  return app;
}

module.exports = { createApp };
