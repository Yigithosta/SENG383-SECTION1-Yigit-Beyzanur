
import { useState } from 'react';
import { useApi } from '../api/useApi.js';
import {
  ApiErrorState,
  PageLoading,
} from '../components/States.jsx';
import {
  getWeekMonday,
  getWeekDays,
  shiftWeek,
  formatWeekRange,
} from '../scheduleDates.js';
import { useChild } from './ChildLayout.jsx';

const AREA_LABELS = {
  language: 'Dil gelişimi',
  motor: 'Motor gelişim',
  cognitive: 'Bilişsel gelişim',
  social_emotional: 'Sosyal-duygusal gelişim',
  self_care: 'Öz bakım',
};

function formatRate(rate) {
  if (rate === null) {
    return 'Görev yok';
  }

  return `%${rate.toLocaleString('tr-TR', {
    maximumFractionDigits: 2,
  })}`;
}

export default function WeeklyStats() {
  const { child } = useChild();

  return (
    <WeeklyStatsContent
      key={child.id}
      childId={child.id}
    />
  );
}

function WeeklyStatsContent({ childId }) {
  const [week, setWeek] = useState(
    () => getWeekMonday()
  );

  const days = getWeekDays(week);

  return (
    <section
      className="content-stack"
      aria-label="Haftalık istatistikler"
    >
      <div className="page-head">
        <h2>Haftalık İstatistikler</h2>

        <p className="muted">
          Görevlerin tamamlanma durumunu haftalık
          ve gelişim alanlarına göre inceleyin.
        </p>
      </div>

      <div className="schedule-toolbar stats-toolbar">
        <button
          type="button"
          className="button"
          onClick={() =>
            setWeek((value) => shiftWeek(value, -1))
          }
        >
          Önceki hafta
        </button>

        <strong
          className="schedule-week"
          data-testid="stats-week"
        >
          {formatWeekRange(
            days[0].date,
            days[6].date
          )}
        </strong>

        <button
          type="button"
          className="button"
          onClick={() =>
            setWeek((value) => shiftWeek(value, 1))
          }
        >
          Sonraki hafta
        </button>
      </div>

      <div className="stats-date-controls">
        <label className="field">
          <span>Hafta seç</span>

          <input
            type="date"
            value={week}
            data-testid="stats-date"
            onChange={(event) => {
              const value = event.target.value;

              if (!value) return;

              const [year, month, day] =
                value.split('-').map(Number);

              setWeek(
                getWeekMonday(
                  new Date(year, month - 1, day)
                )
              );
            }}
          />
        </label>

        <button
          type="button"
          className="button"
          onClick={() => setWeek(getWeekMonday())}
        >
          Bu hafta
        </button>
      </div>

      <StatsResults
        key={`${childId}-${week}`}
        childId={childId}
        week={week}
      />
    </section>
  );
}

function StatsResults({ childId, week }) {
  const path =
    `/api/children/${childId}/stats?week=${week}`;

  const {
    data,
    error,
    loading,
    reload,
  } = useApi(path);

  if (loading) {
    return <PageLoading />;
  }

  if (error) {
  return (
    <div className="content-stack">
      <ApiErrorState
        error={error}
        onRetry={reload}
      />

      {error.status >= 500 && (
        <div>
          <button
            type="button"
            className="button"
            onClick={reload}
          >
            Tekrar dene
          </button>
        </div>
      )}
    </div>
  );
}

  if (!data) {
    return null;
  }

  const { overall, byArea, hasTasks } = data;

  return (
    <div className="content-stack">

      <section
        className="card"
        aria-labelledby="stats-overall-title"
      >
        <div className="card-head">
          <h2 id="stats-overall-title">
            Genel tamamlanma durumu
          </h2>
        </div>

        <div className="card-body content-stack">

          <dl className="stats-metrics">
            <div className="stats-metric">
              <dt>Toplam görev</dt>
              <dd data-testid="stats-total">
                {overall.total}
              </dd>
            </div>

            <div className="stats-metric">
              <dt>Tamamlanan</dt>
              <dd data-testid="stats-completed">
                {overall.completed}
              </dd>
            </div>

            <div className="stats-metric">
              <dt>Bekleyen</dt>
              <dd data-testid="stats-pending">
                {overall.pending}
              </dd>
            </div>
          </dl>

          {!hasTasks ? (
            <p
              className="stats-empty"
              data-testid="stats-empty"
            >
              Bu hafta için görev bulunmuyor.
            </p>
          ) : (
            <div className="stats-overall">
              <CompletionRing
                rate={overall.completionRate}
              />

              <div>
                <h3>Genel tamamlanma oranı</h3>

                <p className="muted">
                  {overall.total} görevden{' '}
                  {overall.completed} tanesi tamamlandı.
                </p>
              </div>
            </div>
          )}

        </div>
      </section>

      <section
        className="card"
        aria-labelledby="stats-areas-title"
      >
        <div className="card-head">
          <h2 id="stats-areas-title">
            Gelişim alanlarına göre istatistikler
          </h2>

          <p className="muted">
            Her gelişim alanındaki görevlerin
            tamamlanma oranı.
          </p>
        </div>

        <div className="card-body">
          <ul
            className="stats-area-list"
            data-testid="stats-area-list"
          >
            {byArea.map((item) => (
              <AreaStats
                key={item.area}
                item={item}
              />
            ))}
          </ul>
        </div>
      </section>

    </div>
  );
}

function CompletionRing({ rate }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const progress = circumference * rate / 100;

  return (
    <div className="stats-ring">
      <svg
        viewBox="0 0 140 140"
        aria-hidden="true"
      >
        <circle
          className="stats-ring-track"
          cx="70"
          cy="70"
          r={radius}
          fill="none"
          strokeWidth="12"
        />

        <circle
          className="stats-ring-progress"
          cx="70"
          cy="70"
          r={radius}
          fill="none"
          strokeWidth="12"
          strokeDasharray={`${progress} ${circumference}`}
          transform="rotate(-90 70 70)"
        />
      </svg>

      <strong
        className="stats-ring-value"
        data-testid="stats-overall-rate"
      >
        {formatRate(rate)}
      </strong>
    </div>
  );
}

function AreaStats({ item }) {
  const label =
    AREA_LABELS[item.area] ?? item.area;

  return (
    <li
      className="stats-area"
      data-testid={`stats-area-${item.area}`}
    >
      <div className="stats-area-head">
        <strong>{label}</strong>

        <span className="muted">
          {item.completed}/{item.total} görev
        </span>

        <strong>
          {formatRate(item.completionRate)}
        </strong>
      </div>

      {item.completionRate !== null && (
        <div
          className="stats-progress"
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={item.completionRate}
        >
          <div
            className="stats-progress-fill"
            style={{
              width: `${item.completionRate}%`,
            }}
          />
        </div>
      )}
    </li>
  );
}
