const { createGeminiProvider } = require('./gemini');
const { createMockProvider } = require('./mock');

// Picks the provider from AI_MODE (docs/SDD.md, NFR-04):
//   mock   (default) fixed summary from the records, no network, no key
//   gemini Google Gemini with GEMINI_API_KEY and optional GEMINI_MODEL
function createAiProvider({ mode = 'mock', apiKey, model } = {}) {
  if (!mode || mode === 'mock') return createMockProvider();
  if (mode === 'gemini') return createGeminiProvider({ apiKey, model: model || undefined });
  throw new Error(`Unknown AI_MODE "${mode}". Use "mock" or "gemini".`);
}

module.exports = { createAiProvider };
