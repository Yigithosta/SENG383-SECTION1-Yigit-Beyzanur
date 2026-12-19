import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeBackend, storeTokenFor, USERS } from '../test/fakeBackend.js';
import { renderApp } from '../test/renderApp.jsx';

const PAGE = '/children/1/summary';
const SUMMARY_API = '/api/children/1/summaries';

// Only Date is faked, so "this week" is fixed while timers and userEvent stay real.
function setToday(year, monthIndex, day) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(year, monthIndex, day, 12));
}

async function openAs(user, routes) {
  const fetchMock = installFakeBackend(routes);
  storeTokenFor(user);
  renderApp(PAGE);
  await screen.findByRole('heading', { name: 'Haftalık özet' });
  return fetchMock;
}

const generate = () => userEvent.click(screen.getByTestId('generate-summary'));
const summaryPosts = (fetchMock) =>
  fetchMock.mock.calls.filter(([path, init]) => path === SUMMARY_API && init?.method === 'POST');

describe('SummaryPage (M8)', () => {
  beforeEach(() => setToday(2026, 10, 18)); // Wednesday 18 November 2026
  afterEach(() => vi.useRealTimers());

  it('is a tab on the child page and starts on the current week', async () => {
    await openAs(USERS.parent);

    const tabs = screen.getByRole('navigation', { name: 'Çocuk sayfaları' });
    expect(within(tabs).getByRole('link', { name: 'Haftalık özet' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByTestId('summary-week')).toHaveTextContent('16 – 22 Kasım 2026');
    expect(screen.queryByTestId('summary-card')).not.toBeInTheDocument();
  });

  it('says the summary is only a suggestion (FR-M8-06)', async () => {
    await openAs(USERS.parent);

    expect(screen.getByText(/teşhis veya tedavi önerisi içermez/)).toBeInTheDocument();
  });

  it('asks for the parent summary of the selected week and labels it as AI-generated (FR-M8-01, FR-M8-04)', async () => {
    const fetchMock = await openAs(USERS.parent);
    expect(screen.getByText(/ebeveyn için hazırlanır/)).toBeInTheDocument();

    await generate();

    const card = await screen.findByTestId('summary-card');
    expect(within(card).getByTestId('ai-label')).toHaveTextContent('AI-generated');
    expect(card).toHaveTextContent('Ebeveyn özeti: bu hafta 4 etkinlik vardı.');
    expect(within(card).getByRole('heading', { level: 2 })).toHaveTextContent('16 – 22 Kasım 2026');
    expect(JSON.parse(summaryPosts(fetchMock)[0][1].body)).toEqual({ week: '2026-11-16' });
    expect(screen.getByTestId('generate-summary')).toHaveTextContent('Yeniden oluştur');
  });

  it('shows the specialist summary to a linked specialist (FR-M8-02)', async () => {
    await openAs(USERS.teacher);
    expect(screen.getByText(/uzman için hazırlanır/)).toBeInTheDocument();

    await generate();

    expect(await screen.findByTestId('summary-card')).toHaveTextContent('Uzman özeti: Dil 1/2.');
  });

  it('links every source to the page that shows it (FR-M8-05)', async () => {
    await openAs(USERS.parent);
    await generate();

    const sources = within(await screen.findByTestId('summary-sources')).getAllByRole('link');
    expect(sources.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Etkinlik · Okuma ve dil çalışması17 Kasım 2026', '/children/1/schedule?week=2026-11-16'],
      ['Görev · Hikaye anlatma16 Kasım 2026', '/children/1/tasks'],
      ['Uzman notu · Öğretmen notu17 Kasım 2026', '/children/1/entries'],
    ]);
  });

  it('opens the schedule on the summarized week from an event source', async () => {
    setToday(2026, 11, 2); // Wednesday 2 December 2026
    await openAs(USERS.parent);

    await userEvent.click(screen.getByRole('button', { name: 'Önceki hafta' }));
    await userEvent.click(screen.getByRole('button', { name: 'Önceki hafta' }));
    expect(screen.getByTestId('summary-week')).toHaveTextContent('16 – 22 Kasım 2026');
    await generate();
    await userEvent.click(await screen.findByRole('link', { name: /Okuma ve dil çalışması/ }));

    expect(await screen.findByRole('heading', { name: 'Haftalık Takvim' })).toBeInTheDocument();
    expect(screen.getByText('16 – 22 Kasım 2026')).toBeInTheDocument();
  });

  it('clears the summary when the week changes, and shows an empty week without the AI label', async () => {
    const fetchMock = await openAs(USERS.parent);
    await generate();
    await screen.findByTestId('summary-card');

    await userEvent.click(screen.getByRole('button', { name: 'Sonraki hafta' }));
    expect(screen.queryByTestId('summary-card')).not.toBeInTheDocument();
    expect(screen.getByTestId('summary-week')).toHaveTextContent('23 – 29 Kasım 2026');

    await generate();

    const card = await screen.findByTestId('summary-card');
    expect(card).toHaveTextContent('Seçilen haftada özetlenecek kayıt yok.');
    expect(screen.queryByTestId('ai-label')).not.toBeInTheDocument();
    expect(JSON.parse(summaryPosts(fetchMock)[1][1].body)).toEqual({ week: '2026-11-23' });
  });

  it('shows the API message and no summary when the answer is held back (FR-M8-06)', async () => {
    await openAs(USERS.parent, {
      [`POST ${SUMMARY_API}`]: async () => ({
        ok: false,
        status: 502,
        json: async () => ({
          error: { code: 'AI_UNSAFE_RESPONSE', message: 'Oluşturulan özet güvenlik kontrolünden geçmedi ve gösterilmedi.' },
        }),
      }),
    });

    await generate();

    expect(await screen.findByTestId('summary-error')).toHaveTextContent('güvenlik kontrolünden geçmedi');
    expect(screen.queryByTestId('summary-card')).not.toBeInTheDocument();
    expect(screen.getByTestId('generate-summary')).toHaveTextContent('Özeti oluştur');
  });

  it('disables the controls while the summary is being prepared', async () => {
    let finish;
    await openAs(USERS.parent, {
      [`POST ${SUMMARY_API}`]: () =>
        new Promise((resolve) => {
          finish = () => resolve({ ok: false, status: 503, json: async () => ({ error: { code: 'AI_NOT_CONFIGURED', message: 'Yapılandırılmamış.' } }) });
        }),
    });

    await generate();

    expect(screen.getByTestId('generate-summary')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Önceki hafta' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Özet hazırlanıyor');
    finish();
    expect(await screen.findByTestId('summary-error')).toHaveTextContent('Yapılandırılmamış.');
  });

  it('shows the access message to an unlinked specialist (FR-M8-03)', async () => {
    installFakeBackend();
    storeTokenFor(USERS.doctor);
    renderApp(PAGE);

    expect(await screen.findByRole('heading', { name: 'Erişim izniniz yok' })).toBeInTheDocument();
    expect(screen.queryByTestId('generate-summary')).not.toBeInTheDocument();
  });

  describe('helpful / incorrect feedback (Appendix A.2)', () => {
    const FEEDBACK_API = `${SUMMARY_API}/feedback`;
    const feedbackPosts = (fetchMock) =>
      fetchMock.mock.calls.filter(([path, init]) => path === FEEDBACK_API && init?.method === 'POST');

    it('sends "helpful" with the rated summary and thanks the reader', async () => {
      const fetchMock = await openAs(USERS.parent);
      await generate();
      await screen.findByTestId('summary-card');

      await userEvent.click(screen.getByTestId('summary-helpful'));

      expect(await screen.findByTestId('summary-feedback-sent')).toHaveTextContent('yararlı');
      expect(screen.queryByTestId('summary-feedback')).not.toBeInTheDocument();
      expect(JSON.parse(feedbackPosts(fetchMock)[0][1].body)).toEqual({
        week: '2026-11-16',
        rating: 'helpful',
        summaryText: 'Ebeveyn özeti: bu hafta 4 etkinlik vardı.',
      });
    });

    it('lets a specialist mark the summary as incorrect with a note', async () => {
      const fetchMock = await openAs(USERS.teacher);
      await generate();
      await screen.findByTestId('summary-card');

      await userEvent.type(screen.getByLabelText('Not (isteğe bağlı)'), '  Dil görevi sayısı yanlış. ');
      await userEvent.click(screen.getByTestId('summary-incorrect'));

      expect(await screen.findByTestId('summary-feedback-sent')).toHaveTextContent('hatalı');
      expect(JSON.parse(feedbackPosts(fetchMock)[0][1].body)).toMatchObject({
        rating: 'incorrect',
        note: 'Dil görevi sayısı yanlış.',
      });
    });

    it('offers a fresh form after the summary is regenerated', async () => {
      await openAs(USERS.parent);
      await generate();
      await userEvent.click(await screen.findByTestId('summary-helpful'));
      await screen.findByTestId('summary-feedback-sent');

      await generate();

      expect(await screen.findByTestId('summary-helpful')).toBeEnabled();
      expect(screen.queryByTestId('summary-feedback-sent')).not.toBeInTheDocument();
    });

    it('shows the API message and keeps the buttons when saving fails', async () => {
      await openAs(USERS.parent, {
        [`POST ${FEEDBACK_API}`]: async () => ({
          ok: false,
          status: 400,
          json: async () => ({ error: { code: 'VALIDATION_ERROR', message: 'Not en fazla 500 karakter olabilir.' } }),
        }),
      });
      await generate();
      await userEvent.click(await screen.findByTestId('summary-incorrect'));

      expect(await screen.findByRole('alert')).toHaveTextContent('Not en fazla 500 karakter olabilir.');
      expect(screen.getByTestId('summary-incorrect')).toBeEnabled();
    });

    it('is not offered for an empty week, which the AI did not write', async () => {
      await openAs(USERS.parent);
      await userEvent.click(screen.getByRole('button', { name: 'Sonraki hafta' }));
      await generate();

      await screen.findByTestId('summary-card');
      expect(screen.queryByTestId('summary-feedback')).not.toBeInTheDocument();
    });
  });
});
