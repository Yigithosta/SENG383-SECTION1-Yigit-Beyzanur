
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  cleanup,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react';

import {
  installFakeBackend,
  storeTokenFor,
  USERS,
} from '../test/fakeBackend.js';

import { renderApp } from '../test/renderApp.jsx';

import {
  getWeekMonday,
  getWeekDays,
} from '../scheduleDates.js';

const PAGE = '/children/1/stats';

function statsPath() {
  return `/api/children/1/stats?week=${getWeekMonday()}`;
}

function json(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function statsResponse() {
  const weekStart = getWeekMonday();
  const days = getWeekDays(weekStart);

  const areas = [
    'language',
    'motor',
    'cognitive',
    'social_emotional',
    'self_care',
  ];

  return json(200, {
    childId: 1,
    weekStart,
    weekEnd: days[6].date,
    hasTasks: true,
    overall: {
      total: 4,
      completed: 3,
      pending: 1,
      completionRate: 75,
    },
    byArea: areas.map((area) => ({
      area,
      total: area === 'language' ? 4 : 0,
      completed: area === 'language' ? 3 : 0,
      pending: area === 'language' ? 1 : 0,
      completionRate:
        area === 'language' ? 75 : null,
    })),
  });
}

function installStatsBackend(handler = statsResponse) {
  return installFakeBackend({
    [`GET ${statsPath()}`]: handler,
  });
}

function statsRequests(fetchMock) {
  return fetchMock.mock.calls.filter(
    ([path]) =>
      String(path).includes('/stats?week=')
  );
}

describe('SCRUM-56 Statistics Integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.unstubAllGlobals();
  });

  it.each(['parent', 'teacher'])(
    'allows the %s to access statistics',
    async (role) => {
      const fetchMock = installStatsBackend();

      storeTokenFor(USERS[role]);

      renderApp(PAGE);

      expect(
        await screen.findByRole('heading', {
          name: 'Haftalık İstatistikler',
        })
      ).toBeInTheDocument();

      expect(
        await screen.findByTestId(
          'stats-overall-rate'
        )
      ).toHaveTextContent('%75');

      expect(statsRequests(fetchMock).length)
        .toBeGreaterThan(0);
    }
  );

  it('shows the statistics navigation tab', async () => {
    installStatsBackend();

    storeTokenFor(USERS.parent);

    renderApp('/children/1');

    const tab = await screen.findByRole(
      'link',
      { name: 'İstatistikler' }
    );

    fireEvent.click(tab);

    expect(
      await screen.findByTestId('stats-total')
    ).toHaveTextContent('4');
  });

  it('blocks an unlinked specialist', async () => {
    const fetchMock = installStatsBackend();

    storeTokenFor(USERS.doctor);

    renderApp(PAGE);

    expect(
      await screen.findByText(
        'Erişim izniniz yok'
      )
    ).toBeInTheDocument();

    expect(
      screen.queryByTestId('stats-total')
    ).not.toBeInTheDocument();

    expect(statsRequests(fetchMock))
      .toHaveLength(0);
  });

  it('blocks a child from the adult statistics route', async () => {
    const fetchMock = installStatsBackend();

    storeTokenFor(USERS.child);

    renderApp(PAGE);

    await screen.findAllByText(
      /Görevlerim|Erişim izniniz yok/
    );

    expect(
      screen.queryByTestId('stats-total')
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole('heading', {
        name: 'Haftalık İstatistikler',
      })
    ).not.toBeInTheDocument();

    expect(statsRequests(fetchMock))
      .toHaveLength(0);
  });

  it('sends an unauthenticated visitor to login', async () => {
    const fetchMock = installStatsBackend();

    renderApp(PAGE);

    await waitFor(() => {
      expect(window.location.pathname)
        .toBe('/login');
    });

    expect(statsRequests(fetchMock))
      .toHaveLength(0);
  });

  it('shows an API error and retries successfully', async () => {
    const handler = vi.fn()
      .mockReturnValueOnce(
        json(500, {
          error: {
            code: 'INTERNAL_ERROR',
            message: 'İstatistikler alınamadı.',
          },
        })
      )
      .mockImplementation(statsResponse);

    installStatsBackend(handler);

    storeTokenFor(USERS.parent);

    renderApp(PAGE);

    expect(
      await screen.findByText(
        'İstatistikler alınamadı.'
      )
    ).toBeInTheDocument();

    expect(
      screen.queryByTestId('stats-total')
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Tekrar dene',
      })
    );

    expect(
      await screen.findByTestId(
        'stats-overall-rate'
      )
    ).toHaveTextContent('%75');
  });

  it('sends an authenticated statistics request', async () => {
    const fetchMock = installStatsBackend();

    storeTokenFor(USERS.parent);

    renderApp(PAGE);

    await screen.findByTestId('stats-total');

    expect(fetchMock).toHaveBeenCalledWith(
      statsPath(),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer token-1',
        }),
      })
    );
  });
});
