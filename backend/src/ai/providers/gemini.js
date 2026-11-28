const { AI_ERRORS } = require('../errors');

// AI_MODE=gemini: Google Gemini through the Interactions API
// (POST /v1beta/interactions, https://aistudio.google.com/api-reference/interactions-api).
// The key is read from GEMINI_API_KEY in backend/.env and is never logged.

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const API_REVISION = '2026-05-20';
// Stable Flash model with no shutdown date announced (checked 28 Nov 2026).
// gemini-2.5-flash shuts down on 1 Dec 2026. Override with GEMINI_MODEL.
const DEFAULT_MODEL = 'gemini-3.8-flash';
const TIMEOUT_MS = 30000;

// The model must answer with this JSON object; ai/summary.js checks it again.
const SUMMARY_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    sourceIds: { type: 'array', items: { type: 'string' } },
  },
  required: ['summary', 'sourceIds'],
};

// The text of the last model_output step, as the SDKs' output_text does.
function outputText(interaction) {
  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];
  const last = steps.filter((s) => s?.type === 'model_output').at(-1);
  const blocks = Array.isArray(last?.content) ? last.content : [];
  return blocks
    .filter((b) => b?.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join('');
}

function createGeminiProvider({ apiKey, model = DEFAULT_MODEL, fetchImpl = fetch, timeoutMs = TIMEOUT_MS } = {}) {
  return {
    name: 'gemini',
    async generate({ systemPrompt, input }) {
      if (!apiKey) throw AI_ERRORS.notConfigured();

      let res;
      try {
        res = await fetchImpl(ENDPOINT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
            'Api-Revision': API_REVISION,
          },
          body: JSON.stringify({
            model,
            input,
            system_instruction: systemPrompt,
            generation_config: { max_output_tokens: 1024 },
            response_format: { type: 'text', mime_type: 'application/json', schema: SUMMARY_SCHEMA },
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        console.error(`Gemini request failed: ${err.name}`);
        throw AI_ERRORS.unavailable();
      }

      if (!res.ok) {
        console.error(`Gemini answered ${res.status}`);
        throw AI_ERRORS.unavailable();
      }

      const interaction = await res.json().catch(() => null);
      // "incomplete" means the answer was cut off (for example at the token
      // limit), so it is not used either.
      if (interaction?.status !== 'completed') {
        console.error(`Gemini interaction status: ${interaction?.status ?? 'unreadable'}`);
        throw interaction ? AI_ERRORS.unavailable() : AI_ERRORS.invalidResponse();
      }

      const text = outputText(interaction);
      if (!text) throw AI_ERRORS.invalidResponse();
      return text;
    },
  };
}

module.exports = { createGeminiProvider, outputText, DEFAULT_MODEL, ENDPOINT };
