import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { todayLocal } from '../format.js';
import { installFakeBackend, storeTokenFor, USERS } from '../test/fakeBackend.js';
import { renderApp } from '../test/renderApp.jsx';
import { MAX_ENTRY_LENGTH } from './EntriesPage.jsx';

const PAGE = '/children/1/entries';
const ENTRIES_API = '/api/children/1/entries';

async function openAs(user, routes) {
  const fetchMock = installFakeBackend(routes);
  storeTokenFor(user);
  renderApp(PAGE);
  await screen.findByTestId('entries-list');
  return fetchMock;
}

const rows = () => within(screen.getByTestId('entries-list')).getAllByTestId('entry-row');
const rowWith = (text) => rows().find((row) => row.textContent.includes(text));
const callsTo = (fetchMock, method) =>
  fetchMock.mock.calls.filter(([path, init]) => path.startsWith(ENTRIES_API) && (init?.method ?? 'GET') === method);

describe('EntriesPage (M5)', () => {
  it('is a tab on the child page', async () => {
    await openAs(USERS.parent);

    const tabs = screen.getByRole('navigation', { name: 'Çocuk sayfaları' });
    expect(within(tabs).getByRole('link', { name: 'Notlar' })).toHaveAttribute('aria-current', 'page');
  });

  describe('as the parent', () => {
    it('shows every entry, newest date first, with author and date (FR-M5-02)', async () => {
      await openAs(USERS.parent);

      expect(rows().map((row) => row.querySelector('.entry-body').textContent)).toEqual([
        'Şekil eşleştirmeyi tamamladı.',
        'Duygularını resimler üzerinden anlattı.',
        'Üç kısa cümleyi yardımsız okudu.',
      ]);
      expect(rowWith('Duygularını')).toHaveTextContent('Murat Psikolog');
      expect(rowWith('Duygularını')).toHaveTextContent('Psikolog · 19 Kasım 2026');
    });

    it('marks only the edited entry as edited (FR-M5-04)', async () => {
      await openAs(USERS.parent);

      expect(within(rowWith('Şekil')).getByText('Düzenlendi')).toHaveAttribute(
        'title',
        'Son düzenleme: 25 Kasım 2026'
      );
      expect(within(rowWith('Üç kısa')).queryByText('Düzenlendi')).not.toBeInTheDocument();
    });

    it('can neither add nor edit entries', async () => {
      await openAs(USERS.parent);

      expect(screen.queryByTestId('entry-form')).not.toBeInTheDocument();
      expect(screen.queryByTestId('edit-entry')).not.toBeInTheDocument();
    });
  });

  describe('as a linked specialist', () => {
    it("offers to edit only the specialist's own entries (FR-M5-03)", async () => {
      await openAs(USERS.teacher);

      expect(within(rowWith('Üç kısa')).getByTestId('edit-entry')).toBeInTheDocument();
      expect(within(rowWith('Şekil')).getByTestId('edit-entry')).toBeInTheDocument();
      expect(within(rowWith('Duygularını')).queryByTestId('edit-entry')).not.toBeInTheDocument();
    });

    it("starts a new entry on today's date", async () => {
      await openAs(USERS.teacher);

      expect(screen.getByLabelText('Gözlem tarihi')).toHaveValue(todayLocal());
      expect(screen.getByText(`0 / ${MAX_ENTRY_LENGTH}`)).toBeInTheDocument();
    });

    it('adds a dated entry (FR-M5-01, FR-M5-02)', async () => {
      const fetchMock = await openAs(USERS.teacher);
      const form = screen.getByTestId('entry-form');

      await userEvent.clear(within(form).getByLabelText('Gözlem tarihi'));
      await userEvent.type(within(form).getByLabelText('Gözlem tarihi'), '2026-11-27');
      await userEvent.type(within(form).getByLabelText('Not'), '  Yirmiye kadar saydı.  ');
      expect(screen.getByText(`24 / ${MAX_ENTRY_LENGTH}`)).toBeInTheDocument();
      await userEvent.click(within(form).getByTestId('save-entry'));

      expect(await screen.findByRole('status')).toHaveTextContent('Not kaydedildi.');
      await waitFor(() => expect(rows()[0]).toHaveTextContent('Yirmiye kadar saydı.'));
      expect(rows()[0]).toHaveTextContent('Öğretmen · 27 Kasım 2026');

      const [, init] = callsTo(fetchMock, 'POST')[0];
      expect(JSON.parse(init.body)).toEqual({ entryDate: '2026-11-27', body: 'Yirmiye kadar saydı.' });
      expect(within(form).getByLabelText('Not')).toHaveValue('');
    });

    it('asks for the text before calling the API', async () => {
      const fetchMock = await openAs(USERS.teacher);

      await userEvent.type(screen.getByLabelText('Not'), '   ');
      await userEvent.click(screen.getByTestId('save-entry'));

      expect(screen.getByTestId('entry-error')).toHaveTextContent('Not metnini yazın.');
      expect(screen.getByLabelText('Not')).toHaveAttribute('aria-invalid', 'true');
      expect(callsTo(fetchMock, 'POST')).toHaveLength(0);
    });

    it('asks for a date before calling the API', async () => {
      const fetchMock = await openAs(USERS.teacher);

      await userEvent.clear(screen.getByLabelText('Gözlem tarihi'));
      await userEvent.type(screen.getByLabelText('Not'), 'Not');
      await userEvent.click(screen.getByTestId('save-entry'));

      expect(screen.getByTestId('entry-error')).toHaveTextContent('Gözlem tarihini seçin.');
      expect(callsTo(fetchMock, 'POST')).toHaveLength(0);
    });

    it('shows the API message when saving fails, for example after being unlinked', async () => {
      await openAs(USERS.teacher, {
        [`POST ${ENTRIES_API}`]: async () => ({
          ok: false,
          status: 403,
          json: async () => ({ error: { code: 'NO_ACCESS', message: 'Bu çocuğun bilgilerine erişim izniniz yok.' } }),
        }),
      });

      await userEvent.type(screen.getByLabelText('Not'), 'Not');
      await userEvent.click(screen.getByTestId('save-entry'));

      expect(await screen.findByTestId('entry-error')).toHaveTextContent(
        'Bu çocuğun bilgilerine erişim izniniz yok.'
      );
      expect(screen.getByLabelText('Not')).toHaveValue('Not');
    });

    it('edits an own entry in place and marks it as edited (FR-M5-03, FR-M5-04)', async () => {
      const fetchMock = await openAs(USERS.teacher);

      await userEvent.click(within(rowWith('Üç kısa')).getByTestId('edit-entry'));
      const editForm = within(rows()[2]).getByTestId('entry-form');
      const text = within(editForm).getByLabelText('Not');
      expect(text).toHaveFocus();
      expect(text).toHaveValue('Üç kısa cümleyi yardımsız okudu.');

      await userEvent.clear(text);
      await userEvent.type(text, 'Dört kısa cümleyi yardımsız okudu.');
      await userEvent.click(within(editForm).getByTestId('save-entry'));

      expect(await screen.findByRole('status')).toHaveTextContent('Not güncellendi.');
      await waitFor(() => expect(rowWith('Dört kısa')).toBeDefined());
      expect(within(rowWith('Dört kısa')).getByText('Düzenlendi')).toBeInTheDocument();

      const [path, init] = callsTo(fetchMock, 'PATCH')[0];
      expect(path).toBe(`${ENTRIES_API}/1`);
      expect(JSON.parse(init.body)).toEqual({ entryDate: '2026-11-17', body: 'Dört kısa cümleyi yardımsız okudu.' });
    });

    it('leaves the entry unchanged when the edit is cancelled', async () => {
      const fetchMock = await openAs(USERS.teacher);

      await userEvent.click(within(rowWith('Üç kısa')).getByTestId('edit-entry'));
      await userEvent.type(within(rows()[2]).getByLabelText('Not'), ' ek');
      await userEvent.click(within(rows()[2]).getByRole('button', { name: 'Vazgeç' }));

      expect(rows()[2].querySelector('.entry-body')).toHaveTextContent('Üç kısa cümleyi yardımsız okudu.');
      expect(callsTo(fetchMock, 'PATCH')).toHaveLength(0);
    });
  });

  it('says so when there are no entries yet', async () => {
    installFakeBackend({
      [`GET ${ENTRIES_API}`]: async () => ({ ok: true, status: 200, json: async () => ({ entries: [] }) }),
    });
    storeTokenFor(USERS.parent);
    renderApp(PAGE);

    expect(await screen.findByText('Henüz not yazılmamış.')).toBeInTheDocument();
  });

  it('shows the access message to an unlinked specialist', async () => {
    installFakeBackend();
    storeTokenFor(USERS.doctor);
    renderApp(PAGE);

    expect(await screen.findByRole('heading', { name: 'Erişim izniniz yok' })).toBeInTheDocument();
    expect(screen.queryByTestId('entries-list')).not.toBeInTheDocument();
  });
});
