const crypto = require('crypto');
const { createApp } = require('./app');
const { openDb } = require('./db');
const { createAiProvider } = require('./ai/providers');

const PORT = process.env.PORT || 3001;

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  // Lets the app start straight from the README without a .env file.
  // A random secret is never guessable, but logins do not survive a restart.
  jwtSecret = crypto.randomBytes(32).toString('hex');
  console.warn(
    'JWT_SECRET is not set: using a temporary secret, so users must log in again after every restart. ' +
    'Set JWT_SECRET in backend/.env (see .env.example).'
  );
}

// M8: AI_MODE=mock (default) or AI_MODE=gemini with GEMINI_API_KEY.
const aiMode = process.env.AI_MODE || 'mock';
const aiProvider = createAiProvider({
  mode: aiMode,
  apiKey: process.env.GEMINI_API_KEY,
  model: process.env.GEMINI_MODEL,
});
if (aiMode === 'gemini' && !process.env.GEMINI_API_KEY) {
  console.warn('AI_MODE=gemini but GEMINI_API_KEY is not set: summary requests will answer 503 AI_NOT_CONFIGURED.');
}
console.log(`AI summaries use the ${aiProvider.name} provider.`);

const db = openDb();

createApp({ db, jwtSecret, aiProvider }).listen(PORT, () => {
  console.log(`Backend listening on http://localhost:${PORT}`);
});
