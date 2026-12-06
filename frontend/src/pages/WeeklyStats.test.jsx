
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  render,
  screen,
  waitFor,
  within,
  fireEvent,
} from '@testing-library/react';

import WeeklyStats from './WeeklyStats.jsx';
import { apiFetch } from '../api/client.js';
import { useChild } from './ChildLayout.jsx';

vi.mock('../api/client.js', () => ({
  apiFetch: vi.fn(),
}));

vi.mock('./ChildLayout.jsx', () => ({
  useChild: vi.fn(),
}));

vi.mock('../scheduleDates.js', async (importOriginal) => {
  const original = await importOriginal();

  return {
    ...original,
    getWeekMonday: (date) =>
      date
        ? original.getWeekMonday(date)
        : '2026-11-30',
  };
});

const AREAS = [
  'language',
  'motor',
  'cognitive',
  'social_emotional',
  'self_care',
];

function areaStats(area, total, completed) {
  return {
    area,
    total,
    completed,
    pending: total - completed,
    completionRate: total
      ? Math.round(completed / total * 10000) / 100
      : null,
  };
}

function makeStats(byArea, options = {}) {
  const total = byArea.reduce(
    (sum, item) => sum + item.total,
    0
  );

  const completed = byArea.reduce(
    (sum, item) => sum + item.completed,
    0
  );

  return {
    childId: 1,
    weekStart: '2026-11-30',
    weekEnd: '2026-12-06',
    hasTasks: total > 0,
    overall: {
      total,
      completed,
      pending: total - completed,
      completionRate: total
        ? Math.round(completed / total * 10000) / 100
        : null,
    },
    byArea,
    ...options,
  };
}

function normalStats() {
  return makeStats([
    areaStats('language', 2, 1),
    areaStats('motor', 1, 1),
    areaStats('cognitive', 0, 0),
    areaStats('social_emotional', 0, 0),
    areaStats('self_care', 0, 0),
  ]);
}

function emptyStats() {
  return makeStats(
    AREAS.map((area) => areaStats(area, 0, 0))
  );
}

describe('SCRUM-56 Weekly Statistics UI (M7)', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    useChild.mockReturnValue({
      child: {
        id: 1,
        name: 'Synthetic Child',
        relation: 'parent',
      },
    });

    apiFetch.mockResolvedValue(normalStats());
  });

  it('renders the weekly statistics page', async () => {
    render(<WeeklyStats />);

    expect(
      screen.getByRole('heading', {
        name: 'Haftalık İstatistikler',
      })
    ).toBeInTheDocument();

    expect(
      await screen.findByTestId('stats-total')
    ).toHaveTextContent('3');
  });

  it('requests statistics for the correct child and week', async () => {
    render(<WeeklyStats />);

    await waitFor(() => {
      expect(apiFetch).toHaveBeenCalledWith(
        '/api/children/1/stats?week=2026-11-30',
        expect.objectContaining({
          signal: expect.anything(),
        })
      );
    });
  });

  it('shows total, completed and pending counts', async () => {
    render(<WeeklyStats />);

    expect(
      await screen.findByTestId('stats-total')
    ).toHaveTextContent('3');

    expect(
      screen.getByTestId('stats-completed')
    ).toHaveTextContent('2');

    expect(
      screen.getByTestId('stats-pending')
    ).toHaveTextContent('1');
  });

  it('displays the overall completion rate', async () => {
    render(<WeeklyStats />);

    expect(
      await screen.findByTestId('stats-overall-rate')
    ).toHaveTextContent('%66,67');
  });

  it('displays all five development areas', async () => {
    render(<WeeklyStats />);

    const list = await screen.findByTestId(
      'stats-area-list'
    );

    expect(
      within(list).getAllByRole('listitem')
    ).toHaveLength(5);

    for (const area of AREAS) {
      expect(
        screen.getByTestId(`stats-area-${area}`)
      ).toBeInTheDocument();
    }
  });

  it('displays the correct area completion rates', async () => {
    render(<WeeklyStats />);

    const language = await screen.findByTestId(
      'stats-area-language'
    );

    expect(language).toHaveTextContent('Dil gelişimi');
    expect(language).toHaveTextContent('1/2 görev');
    expect(language).toHaveTextContent('%50');

    const motor = screen.getByTestId(
      'stats-area-motor'
    );

    expect(motor).toHaveTextContent('%100');
  });

  it('displays accessible progress indicators', async () => {
    render(<WeeklyStats />);

    const progress = await screen.findByRole(
      'progressbar',
      { name: 'Dil gelişimi' }
    );

    expect(progress).toHaveAttribute(
      'aria-valuenow',
      '50'
    );

    expect(progress).toHaveAttribute(
      'aria-valuemax',
      '100'
    );
  });

  it('does not show a percentage for areas without tasks', async () => {
    render(<WeeklyStats />);

    const area = await screen.findByTestId(
      'stats-area-cognitive'
    );

    expect(area).toHaveTextContent('Görev yok');

    expect(
      within(area).queryByRole('progressbar')
    ).not.toBeInTheDocument();
  });

  it('shows an empty state for a week without tasks', async () => {
    apiFetch.mockResolvedValue(emptyStats());

    render(<WeeklyStats />);

    expect(
      await screen.findByTestId('stats-empty')
    ).toHaveTextContent(
      'Bu hafta için görev bulunmuyor.'
    );

    expect(
      screen.queryByTestId('stats-overall-rate')
    ).not.toBeInTheDocument();

    expect(
      screen.getByTestId('stats-total')
    ).toHaveTextContent('0');
  });

  it('shows zero percent for pending tasks', async () => {
    apiFetch.mockResolvedValue(
      makeStats(
        AREAS.map((area) =>
          areaStats(
            area,
            area === 'language' ? 2 : 0,
            0
          )
        )
      )
    );

    render(<WeeklyStats />);

    expect(
      await screen.findByTestId('stats-overall-rate')
    ).toHaveTextContent('%0');

    expect(
      screen.queryByTestId('stats-empty')
    ).not.toBeInTheDocument();
  });

  it('shows 100 percent when all tasks are completed', async () => {
    apiFetch.mockResolvedValue(
      makeStats(
        AREAS.map((area) =>
          areaStats(
            area,
            area === 'language' ? 2 : 0,
            area === 'language' ? 2 : 0
          )
        )
      )
    );

    render(<WeeklyStats />);

    expect(
      await screen.findByTestId('stats-overall-rate')
    ).toHaveTextContent('%100');
  });

  it('loads the previous week', async () => {
    render(<WeeklyStats />);

    await screen.findByTestId('stats-total');

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Önceki hafta',
      })
    );

    await waitFor(() => {
      expect(apiFetch).toHaveBeenLastCalledWith(
        '/api/children/1/stats?week=2026-11-23',
        expect.objectContaining({
          signal: expect.anything(),
        })
      );
    });
  });

  it('loads the next week', async () => {
    render(<WeeklyStats />);

    await screen.findByTestId('stats-total');

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Sonraki hafta',
      })
    );

    await waitFor(() => {
      expect(apiFetch).toHaveBeenLastCalledWith(
        '/api/children/1/stats?week=2026-12-07',
        expect.objectContaining({
          signal: expect.anything(),
        })
      );
    });
  });

  it('normalizes a selected date to its Monday', async () => {
    render(<WeeklyStats />);

    await screen.findByTestId('stats-total');

    fireEvent.change(
      screen.getByTestId('stats-date'),
      {
        target: {
          value: '2026-12-16',
        },
      }
    );

    await waitFor(() => {
      expect(apiFetch).toHaveBeenLastCalledWith(
        '/api/children/1/stats?week=2026-12-14',
        expect.objectContaining({
          signal: expect.anything(),
        })
      );
    });

    expect(
      screen.getByTestId('stats-date')
    ).toHaveValue('2026-12-14');
  });

  it('returns to the current week', async () => {
    render(<WeeklyStats />);

    await screen.findByTestId('stats-total');

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Sonraki hafta',
      })
    );

    await screen.findByTestId('stats-total');

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Bu hafta',
      })
    );

    await waitFor(() => {
      expect(apiFetch).toHaveBeenLastCalledWith(
        '/api/children/1/stats?week=2026-11-30',
        expect.objectContaining({
          signal: expect.anything(),
        })
      );
    });
  });

  it('does not show old results while another week loads', async () => {
    apiFetch
      .mockResolvedValueOnce(normalStats())
      .mockImplementationOnce(
        () => new Promise(() => {})
      );

    render(<WeeklyStats />);

    await screen.findByTestId('stats-total');

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Sonraki hafta',
      })
    );

    expect(
      screen.queryByTestId('stats-total')
    ).not.toBeInTheDocument();

    expect(
      screen.queryByTestId('stats-overall-rate')
    ).not.toBeInTheDocument();
  });

  it('displays updated statistics after changing weeks', async () => {
    apiFetch
      .mockResolvedValueOnce(normalStats())
      .mockResolvedValueOnce(
        emptyStats()
      );

    render(<WeeklyStats />);

    expect(
      await screen.findByTestId('stats-total')
    ).toHaveTextContent('3');

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Sonraki hafta',
      })
    );

    expect(
      await screen.findByTestId('stats-empty')
    ).toBeInTheDocument();

    expect(
      screen.getByTestId('stats-total')
    ).toHaveTextContent('0');
  });

  it('supports the linked specialist view', async () => {
    useChild.mockReturnValue({
      child: {
        id: 1,
        name: 'Synthetic Child',
        relation: 'specialist',
      },
    });

    render(<WeeklyStats />);

    expect(
      await screen.findByTestId('stats-total')
    ).toHaveTextContent('3');
  });

  it('requests new statistics when the child changes', async () => {
    const { rerender } = render(<WeeklyStats />);

    await screen.findByTestId('stats-total');

    useChild.mockReturnValue({
      child: {
        id: 2,
        name: 'Second Synthetic Child',
        relation: 'parent',
      },
    });

    apiFetch.mockResolvedValue(
      makeStats([], {
        childId: 2,
      })
    );

    rerender(<WeeklyStats />);

    await waitFor(() => {
      expect(apiFetch).toHaveBeenLastCalledWith(
        '/api/children/2/stats?week=2026-11-30',
        expect.objectContaining({
          signal: expect.anything(),
        })
      );
    });

    expect(
      await screen.findByTestId('stats-empty')
    ).toBeInTheDocument();
  });

  it('does not display statistics when the API rejects the request', async () => {
    apiFetch.mockRejectedValue(
      Object.assign(
        new Error('İstatistikler alınamadı.'),
        {
          status: 500,
          code: 'INTERNAL_ERROR',
        }
      )
    );

    render(<WeeklyStats />);

    await waitFor(() => {
      expect(
        screen.queryByTestId('stats-total')
      ).not.toBeInTheDocument();

      expect(apiFetch).toHaveBeenCalled();
    });

    expect(
      screen.queryByTestId('stats-overall-rate')
    ).not.toBeInTheDocument();
  });
});
