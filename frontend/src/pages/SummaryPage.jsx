import {
  ArrowClockwise,
  CalendarBlank,
  CaretLeft,
  CaretRight,
  CheckCircle,
  CheckSquare,
  Info,
  Notepad,
  Sparkle,
  ThumbsDown,
  ThumbsUp,
  WarningCircle,
} from '@phosphor-icons/react';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { apiFetch } from '../api/client.js';
import { formatDate } from '../format.js';
import { formatWeekRange, getWeekDays, getWeekMonday, shiftWeek } from '../scheduleDates.js';
import { TEST_IDS } from '../testIds.js';
import { useChild } from './ChildLayout.jsx';

// M8 – Weekly AI summary (FR-M8-01 – FR-M8-06). The parent and linked
// specialists choose a week and ask for a summary; the API picks the prompt
// for the caller's role. The child never reaches this page (adults only).

const SOURCE_TYPES = {
  event: { label: 'Etkinlik', Icon: CalendarBlank },
  task: { label: 'Görev', Icon: CheckSquare },
  entry: { label: 'Uzman notu', Icon: Notepad },
};

// FR-M8-05: where each kind of source record is shown.
function sourcePath(childId, source, weekStart) {
  if (source.type === 'event') return `/children/${childId}/schedule?week=${weekStart}`;
  if (source.type === 'task') return `/children/${childId}/tasks`;
  return `/children/${childId}/entries`;
}

export default function SummaryPage() {
  const { child } = useChild();
  const [week, setWeek] = useState(() => getWeekMonday());
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  function changeWeek(step) {
    setWeek((value) => shiftWeek(value, step));
    setSummary(null);
    setError(null);
  }

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const data = await apiFetch(`/api/children/${child.id}/summaries`, {
        method: 'POST',
        body: { week },
      });
      setSummary(data.summary);
    } catch (err) {
      // 502 AI_UNSAFE_RESPONSE / AI_UNAVAILABLE / AI_INVALID_RESPONSE,
      // 503 AI_NOT_CONFIGURED: the API message is already in Turkish.
      setSummary(null);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const forWhom = child.relation === 'parent' ? 'ebeveyn' : 'uzman';

  return (
    <div className="content-stack">
      <section className="card" aria-labelledby="summary-title">
        <div className="card-head">
          <h2 id="summary-title">Haftalık özet</h2>
          <p className="muted">
            Seçilen haftanın etkinlik, görev ve uzman notlarından yapay zekâ ile {forWhom} için hazırlanır.
          </p>
        </div>

        <div className="card-body summary-controls">
          <div className="summary-week" role="group" aria-label="Hafta seçimi">
            <button
              type="button"
              className="button button-icon"
              onClick={() => changeWeek(-1)}
              disabled={busy}
              aria-label="Önceki hafta"
            >
              <CaretLeft size={16} weight="bold" aria-hidden="true" />
            </button>
            <strong className="summary-week-label" data-testid={TEST_IDS.summaryWeek} aria-live="polite">
              {formatWeekRange(week, getWeekDays(week)[6].date)}
            </strong>
            <button
              type="button"
              className="button button-icon"
              onClick={() => changeWeek(1)}
              disabled={busy}
              aria-label="Sonraki hafta"
            >
              <CaretRight size={16} weight="bold" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            className="button button-primary"
            onClick={generate}
            disabled={busy}
            data-testid={TEST_IDS.generateSummary}
          >
            {summary ? (
              <ArrowClockwise size={18} weight="bold" aria-hidden="true" />
            ) : (
              <Sparkle size={18} weight="bold" aria-hidden="true" />
            )}
            {busy ? 'Özet hazırlanıyor' : summary ? 'Yeniden oluştur' : 'Özeti oluştur'}
          </button>
        </div>

        <p className="card-body summary-note muted">
          <Info size={16} aria-hidden="true" />
          Özet yalnızca bir öneridir; teşhis veya tedavi önerisi içermez. Kararlar size ve çocuğun uzmanlarına aittir.
        </p>
      </section>

      {busy && (
        <p className="loading" role="status">
          Özet hazırlanıyor
        </p>
      )}

      {error && !busy && (
        <p className="form-error" role="alert" data-testid={TEST_IDS.summaryError}>
          <WarningCircle size={18} weight="fill" aria-hidden="true" />
          {error}
        </p>
      )}

      {/* The card unmounts while busy, so a new summary gets an empty feedback form. */}
      {summary && !busy && <AiSummaryCard summary={summary} childId={child.id} />}
    </div>
  );
}

function AiSummaryCard({ summary, childId }) {
  const weekText = formatWeekRange(summary.week.start, summary.week.end);

  // A week without records is answered without the AI, so it gets no label.
  if (!summary.aiGenerated) {
    return (
      <section className="state" data-testid={TEST_IDS.summaryCard}>
        <div>
          <h2>{weekText}</h2>
          <p>{summary.text}</p>
        </div>
      </section>
    );
  }

  return (
    <article className="card summary-card" aria-labelledby="summary-card-title" data-testid={TEST_IDS.summaryCard}>
      <div className="card-head summary-card-head">
        <div>
          <h2 id="summary-card-title">{weekText}</h2>
          <p className="muted">Oluşturulma: {formatDate(summary.generatedAt.slice(0, 10))}</p>
        </div>
        {/* FR-M8-04: always labelled as AI-generated. */}
        <span className="tag tag-ai" data-testid={TEST_IDS.aiLabel}>
          <Sparkle size={14} weight="fill" aria-hidden="true" />
          AI-generated · Yapay zekâ ile oluşturuldu
        </span>
      </div>

      <div className="card-body summary-body">
        <p className="summary-text">{summary.text}</p>

        <section aria-labelledby="summary-sources-title">
          <h3 id="summary-sources-title" className="summary-sources-title">
            Kaynak kayıtlar
          </h3>
          {summary.sources.length === 0 ? (
            <p className="muted">Özet belirli bir kayda dayandırılmadı.</p>
          ) : (
            <ul className="summary-sources" data-testid={TEST_IDS.summarySources}>
              {summary.sources.map((source) => {
                const { label, Icon } = SOURCE_TYPES[source.type] ?? SOURCE_TYPES.entry;
                return (
                  <li key={source.id}>
                    <Link to={sourcePath(childId, source, summary.week.start)} className="summary-source">
                      <Icon size={16} aria-hidden="true" />
                      <span>
                        <span className="summary-source-type">{label}</span> · {source.label}
                      </span>
                      <span className="muted">{formatDate(source.date)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <SummaryFeedback summary={summary} childId={childId} />
      </div>
    </article>
  );
}

const MAX_FEEDBACK_NOTE = 500;

// Appendix A.2: the reader marks the summary as helpful or incorrect, with an
// optional note. The rating is stored with the rated text on the server.
function SummaryFeedback({ summary, childId }) {
  const id = useId();
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(null);
  const [sent, setSent] = useState(null);
  const [error, setError] = useState(null);

  async function send(rating) {
    setSending(rating);
    setError(null);
    try {
      await apiFetch(`/api/children/${childId}/summaries/feedback`, {
        method: 'POST',
        body: { week: summary.week.start, rating, summaryText: summary.text, note: note.trim() || undefined },
      });
      setSent(rating);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(null);
    }
  }

  if (sent) {
    return (
      <p className="form-success" role="status" data-testid={TEST_IDS.summaryFeedbackSent}>
        <CheckCircle size={18} weight="fill" aria-hidden="true" />
        Geri bildiriminiz kaydedildi: {sent === 'helpful' ? 'yararlı' : 'hatalı'}. Teşekkürler.
      </p>
    );
  }

  return (
    <section className="summary-feedback" aria-labelledby={`${id}-title`} data-testid={TEST_IDS.summaryFeedback}>
      <h3 id={`${id}-title`} className="summary-sources-title">
        Bu özet nasıldı?
      </h3>

      <div className="field">
        <label htmlFor={`${id}-note`}>Not (isteğe bağlı)</label>
        <textarea
          id={`${id}-note`}
          value={note}
          maxLength={MAX_FEEDBACK_NOTE}
          rows={2}
          onChange={(e) => setNote(e.target.value)}
          disabled={Boolean(sending)}
          data-testid={TEST_IDS.summaryFeedbackNote}
        />
      </div>

      <div className="summary-feedback-actions">
        <button
          type="button"
          className="button"
          onClick={() => send('helpful')}
          disabled={Boolean(sending)}
          data-testid={TEST_IDS.summaryHelpful}
        >
          <ThumbsUp size={18} weight="bold" aria-hidden="true" />
          Yararlı
        </button>
        <button
          type="button"
          className="button"
          onClick={() => send('incorrect')}
          disabled={Boolean(sending)}
          data-testid={TEST_IDS.summaryIncorrect}
        >
          <ThumbsDown size={18} weight="bold" aria-hidden="true" />
          Hatalı
        </button>
      </div>

      {error && (
        <p className="form-error" role="alert">
          <WarningCircle size={18} weight="fill" aria-hidden="true" />
          {error}
        </p>
      )}
    </section>
  );
}

