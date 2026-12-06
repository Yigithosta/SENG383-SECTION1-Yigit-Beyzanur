const { containsForbiddenWording, parseAnswer } = require('../src/ai/summary');
const { createAiProvider } = require('../src/ai/providers');
const { createGeminiProvider, outputText, DEFAULT_MODEL, ENDPOINT } = require('../src/ai/providers/gemini');
const { createMockProvider } = require('../src/ai/providers/mock');

// M8 AI module units: the safety check (FR-M8-06, NFR-03), the provider
// switch (NFR-04) and the Gemini provider against a fake fetch, so no test
// ever calls the real service.

describe('containsForbiddenWording (FR-M8-06)', () => {
  it.each([
    'Teşhis için uzmana başvurulmalı.',
    'teşhisi kesinleşti',
    'Tedavisine başlanmalı.',
    'ilaç kullanımı',
    'ilacı düzenli almalı',
    'Reçete yazılabilir.',
    'Bu bir tanı değildir ama',
    'tanısı konulmuş',
    'öğrenme bozukluğu',
    'Down sendromu',
    'otizm belirtileri',
    'DEHB olabilir',
    'possible ADHD',
    'a treatment plan',
  ])('flags "%s"', (text) => {
    expect(containsForbiddenWording(text)).toBe(true);
  });

  it.each([
    'Duyguları tanıma görevini tamamladı.',
    'Yeni kelimeleri tanıdı ve tanımladı.',
    'Doktor görüşmesi yapıldı.',
    'Psikolog görüşmesinde duygularını anlattı.',
    'Motor becerilerde ilerleme var.',
    'Bilişsel görevlerin hepsi tamamlandı.',
  ])('allows "%s"', (text) => {
    expect(containsForbiddenWording(text)).toBe(false);
  });
});

describe('parseAnswer', () => {
  it('reads summary and string source ids', () => {
    expect(parseAnswer('{"summary":" Özet ","sourceIds":["task-1",2]}')).toEqual({
      summary: 'Özet',
      sourceIds: ['task-1'],
    });
  });

  it('treats a missing sourceIds as none', () => {
    expect(parseAnswer('{"summary":"Özet"}').sourceIds).toEqual([]);
  });

  it.each([null, undefined, '', 'null', '[]', '{"summary": 5}'])('rejects %p', (raw) => {
    expect(() => parseAnswer(raw)).toThrow(expect.objectContaining({ code: 'AI_INVALID_RESPONSE' }));
  });
});

describe('createAiProvider (NFR-04)', () => {
  it('uses the mock when AI_MODE is empty or mock', () => {
    expect(createAiProvider({}).name).toBe('mock');
    expect(createAiProvider({ mode: '' }).name).toBe('mock');
    expect(createAiProvider({ mode: 'mock' }).name).toBe('mock');
  });

  it('uses Gemini for AI_MODE=gemini', () => {
    expect(createAiProvider({ mode: 'gemini', apiKey: 'k' }).name).toBe('gemini');
  });

  it('refuses an unknown mode at startup', () => {
    expect(() => createAiProvider({ mode: 'openai' })).toThrow('Unknown AI_MODE "openai"');
  });
});

describe('mock provider', () => {
  it('answers valid JSON citing every record, without a network call', async () => {
    const records = [
      { sourceId: 'event-1', type: 'event' },
      { sourceId: 'task-2', type: 'task', area: 'motor', completed: true },
    ];

    const raw = await createMockProvider().generate({ role: 'specialist', records });

    const answer = parseAnswer(raw);
    expect(answer.sourceIds).toEqual(['event-1', 'task-2']);
    expect(answer.summary).toContain('Motor 1/1');
    expect(containsForbiddenWording(answer.summary)).toBe(false);
  });

  it('mentions only the kinds of records the week has', async () => {
    const raw = await createMockProvider().generate({
      role: 'parent',
      records: [{ sourceId: 'entry-1', type: 'entry' }],
    });

    const { summary } = parseAnswer(raw);
    expect(summary).toMatch(/^Uzmanlar 1 gözlem notu yazdı\./);
    expect(summary).not.toContain('etkinlik');
    expect(summary).not.toContain('görevin');
  });
});

describe('Gemini provider (Interactions API)', () => {
  const KEY = 'test-key-not-real';
  const request = { systemPrompt: 'Sistem talimatı', input: 'Kayıtlar' };

  const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  const completed = (text) => ({
    status: 'completed',
    steps: [
      { type: 'user_input', content: [{ type: 'text', text: 'Kayıtlar' }] },
      { type: 'thought', content: [{ type: 'text', text: 'düşünce' }] },
      { type: 'model_output', content: [{ type: 'text', text }] },
    ],
  });

  let errorSpy;
  beforeEach(() => {
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    // The API key must never reach the logs.
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(KEY);
    errorSpy.mockRestore();
  });

  it('sends the system prompt, records and JSON schema with the key in a header', async () => {
    const fetchImpl = jest.fn(async () => reply(200, completed('{"summary":"Özet","sourceIds":[]}')));

    const text = await createGeminiProvider({ apiKey: KEY, fetchImpl }).generate(request);

    expect(text).toBe('{"summary":"Özet","sourceIds":[]}');
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(ENDPOINT);
    expect(url).not.toContain(KEY);
    expect(init.method).toBe('POST');
    expect(init.headers['x-goog-api-key']).toBe(KEY);
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      model: DEFAULT_MODEL,
      input: 'Kayıtlar',
      system_instruction: 'Sistem talimatı',
      generation_config: { max_output_tokens: 1024 },
      response_format: { type: 'text', mime_type: 'application/json' },
    });
    expect(body.response_format.schema.required).toEqual(['summary', 'sourceIds']);
  });

  it('uses GEMINI_MODEL when it is set', async () => {
    const fetchImpl = jest.fn(async () => reply(200, completed('{}')));

    await createGeminiProvider({ apiKey: KEY, model: 'gemini-3.6-flash', fetchImpl }).generate(request);

    expect(JSON.parse(fetchImpl.mock.calls[0][1].body).model).toBe('gemini-3.6-flash');
  });

  it('answers AI_NOT_CONFIGURED without a key, before any request', async () => {
    const fetchImpl = jest.fn();

    await expect(createGeminiProvider({ fetchImpl }).generate(request)).rejects.toMatchObject({
      code: 'AI_NOT_CONFIGURED',
      status: 503,
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('uses gemini-3.5-flash-lite by default', () => {
    expect(DEFAULT_MODEL).toBe('gemini-3.5-flash-lite');
  });

  it.each([429, 503])('sends the request once more after a %i and uses the second answer', async (status) => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(reply(status, { error: { message: 'busy' } }))
      .mockResolvedValueOnce(reply(200, completed('{"summary":"Özet","sourceIds":[]}')));

    const text = await createGeminiProvider({ apiKey: KEY, fetchImpl, retryDelayMs: 0 }).generate(request);

    expect(text).toBe('{"summary":"Özet","sourceIds":[]}');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[1][1].body).toBe(fetchImpl.mock.calls[0][1].body);
  });

  it('gives up with AI_UNAVAILABLE when the second request is also overloaded', async () => {
    const fetchImpl = jest.fn(async () => reply(503, { error: { message: 'busy' } }));

    await expect(
      createGeminiProvider({ apiKey: KEY, fetchImpl, retryDelayMs: 0 }).generate(request)
    ).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it.each([400, 401, 500])('does not retry a %i', async (status) => {
    const fetchImpl = jest.fn(async () => reply(status, { error: { message: 'x' } }));

    await expect(
      createGeminiProvider({ apiKey: KEY, fetchImpl, retryDelayMs: 0 }).generate(request)
    ).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['an HTTP error', async () => reply(429, { errors: [{ message: 'quota' }] })],
    ['a network failure', async () => { throw new TypeError('fetch failed'); }],
    ['a failed interaction', async () => reply(200, { status: 'failed', errors: [{ code: 'x', message: 'y' }] })],
    ['an answer cut off at the token limit', async () => reply(200, { ...completed('{"summ'), status: 'incomplete' })],
  ])('answers AI_UNAVAILABLE for %s', async (_case, fetchImpl) => {
    await expect(createGeminiProvider({ apiKey: KEY, fetchImpl, retryDelayMs: 0 }).generate(request)).rejects.toMatchObject({
      code: 'AI_UNAVAILABLE',
    });
  });

  it.each([
    ['a body that is not JSON', async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('x'); } })],
    ['a completed interaction without text', async () => reply(200, { status: 'completed', steps: [] })],
  ])('answers AI_INVALID_RESPONSE for %s', async (_case, fetchImpl) => {
    await expect(createGeminiProvider({ apiKey: KEY, fetchImpl }).generate(request)).rejects.toMatchObject({
      code: 'AI_INVALID_RESPONSE',
    });
  });
});

describe('outputText', () => {
  it('joins the text blocks of the last model output', () => {
    expect(
      outputText({
        steps: [
          { type: 'model_output', content: [{ type: 'text', text: 'eski' }] },
          { type: 'model_output', content: [{ type: 'text', text: '{"a":' }, { type: 'image' }, { type: 'text', text: '1}' }] },
        ],
      })
    ).toBe('{"a":1}');
  });

  it.each([undefined, {}, { steps: 'x' }, { steps: [{ type: 'model_output' }] }])('is empty for %p', (value) => {
    expect(outputText(value)).toBe('');
  });
});
