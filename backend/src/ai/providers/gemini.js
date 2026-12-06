const { AI_ERRORS } = require('../errors');

// AI_MODE=gemini: Google Gemini through the Interactions API
// (POST /v1beta/interactions, https://aistudio.google.com/api-reference/interactions-api).
// The key is read from GEMINI_API_KEY in backend/.env and is never logged.

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const API_REVISION = '2026-05-20';
// Stable Flash-Lite model. gemini-3.8-flash answered 503 ("high demand") or
// timed out in our tests on 28 Nov and 6 Dec 2026, while this one answered in
// 2–4 seconds. Override with GEMINI_MODEL.
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const TIMEOUT_MS = 30000;
// 503 (overloaded) and 429 (rate limit) are usually short-lived, so the
// request is sent once more after a short wait before giving up.
const RETRY_STATUSES = new Set([429, 503]);
const RETRY_DELAY_MS = 1000;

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

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function createGeminiProvider({
  apiKey,
  model = DEFAULT_MODEL,
  fetchImpl = fetch,
  timeoutMs = TIMEOUT_MS,
  retryDelayMs = RETRY_DELAY_MS,
} = {}) {
  return {
    name: 'gemini',
    async generate({ systemPrompt, input }) {
      if (!apiKey) throw AI_ERRORS.notConfigured();

      const body = JSON.stringify({
        model,
        input,
        system_instruction: systemPrompt,
        generation_config: { max_output_tokens: 1024 },
        response_format: { type: 'text', mime_type: 'application/json', schema: SUMMARY_SCHEMA },
      });

      let res;
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        try {
          res = await fetchImpl(ENDPOINT, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
              'Api-Revision': API_REVISION,
            },
            body,
            signal: AbortSignal.timeout(timeoutMs),
          });
        } catch (err) {
          console.error(`Gemini request failed: ${err.name}`);
          throw AI_ERRORS.unavailable();
        }

        if (attempt === 1 && RETRY_STATUSES.has(res.status)) {
          console.error(`Gemini answered ${res.status}, trying once more`);
          await wait(retryDelayMs);
          continue;
        }
        break;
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
