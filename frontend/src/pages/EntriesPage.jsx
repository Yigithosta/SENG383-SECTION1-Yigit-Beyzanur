import { CheckCircle, NotePencil, PencilSimple, WarningCircle } from '@phosphor-icons/react';
import { useId, useState } from 'react';
import { apiFetch } from '../api/client.js';
import { useApi } from '../api/useApi.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { ApiErrorState, PageLoading } from '../components/States.jsx';
import { formatDate, initials, SPECIALIST_TYPES, todayLocal } from '../format.js';
import { TEST_IDS } from '../testIds.js';
import { useChild } from './ChildLayout.jsx';

// Same limit as MAX_BODY_LENGTH in backend/src/routes/entries.js.
export const MAX_ENTRY_LENGTH = 2000;

// M5 – Specialist observation entries (FR-M5-01 – FR-M5-06).
// A linked specialist adds dated entries and edits their own; the parent reads
// every entry. The child never reaches this page (ChildLayout is adults only),
// and the API refuses the child as well.
export default function EntriesPage() {
  const { child } = useChild();
  const { user } = useAuth();
  const isSpecialist = child.relation === 'specialist';
  const path = `/api/children/${child.id}/entries`;
  const { data, error, loading, reload } = useApi(path);
  const entries = data?.entries ?? [];

  const [notice, setNotice] = useState(null);
  const [editingId, setEditingId] = useState(null);

  function saved(message) {
    setNotice(message);
    setEditingId(null);
    reload();
  }

  return (
    <div className="content-stack">
      {isSpecialist && (
        <EntryForm
          className="card"
          title="Yeni not"
          url={path}
          method="POST"
          initial={{ entryDate: todayLocal(), body: '' }}
          submitLabel="Notu kaydet"
          onSaved={() => saved('Not kaydedildi.')}
        />
      )}

      {notice && (
        <p className="form-success" role="status">
          <CheckCircle size={18} weight="fill" aria-hidden="true" />
          {notice}
        </p>
      )}

      <section className="card" aria-labelledby="entries-title">
        <div className="card-head">
          <h2 id="entries-title">Uzman notları</h2>
          <p className="muted">
            {isSpecialist
              ? 'Bağlı uzmanların notlarını görebilir, sadece kendi notlarınızı düzenleyebilirsiniz.'
              : `${child.name} için bağlı uzmanların yazdığı gözlem notları.`}
          </p>
        </div>

        {loading && !data && <PageLoading />}
        {error && (
          <div className="card-body">
            <ApiErrorState error={error} onRetry={reload} />
          </div>
        )}
        {data && entries.length === 0 && (
          <p className="card-body muted">Henüz not yazılmamış.</p>
        )}

        {entries.length > 0 && (
          <ul className="entry-list" data-testid={TEST_IDS.entriesList}>
            {entries.map((entry) => (
              <li key={entry.id} className="entry" data-testid={TEST_IDS.entryRow}>
                {editingId === entry.id ? (
                  <EntryForm
                    title={`${formatDate(entry.entryDate)} tarihli notu düzenle`}
                    url={`${path}/${entry.id}`}
                    method="PATCH"
                    initial={{ entryDate: entry.entryDate, body: entry.body }}
                    submitLabel="Değişiklikleri kaydet"
                    onSaved={() => saved('Not güncellendi.')}
                    onCancel={() => setEditingId(null)}
                  />
                ) : (
                  <EntryView
                    entry={entry}
                    canEdit={isSpecialist && entry.specialist.id === user.id}
                    onEdit={() => {
                      setNotice(null);
                      setEditingId(entry.id);
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function EntryView({ entry, canEdit, onEdit }) {
  const { specialist } = entry;

  return (
    <article className="entry-view">
      <div className="entry-head">
        <span className="avatar" aria-hidden="true">
          {initials(specialist.name)}
        </span>
        <div className="person-text">
          <p className="person-name">{specialist.name}</p>
          <p className="muted">
            {SPECIALIST_TYPES[specialist.specialistType] ?? specialist.specialistType} ·{' '}
            <time dateTime={entry.entryDate}>{formatDate(entry.entryDate)}</time>
          </p>
        </div>
        {/* FR-M5-04 */}
        {entry.edited && (
          <span className="tag" title={`Son düzenleme: ${formatDate(entry.updatedAt)}`}>
            Düzenlendi
          </span>
        )}
        {canEdit && (
          <button
            type="button"
            className="button"
            onClick={onEdit}
            aria-label={`${formatDate(entry.entryDate)} tarihli notu düzenle`}
            data-testid={TEST_IDS.editEntry}
          >
            <PencilSimple size={16} weight="bold" aria-hidden="true" />
            Düzenle
          </button>
        )}
      </div>
      <p className="entry-body">{entry.body}</p>
    </article>
  );
}

// Used for a new entry (POST) and for editing one in place (PATCH).
function EntryForm({ className = '', title, url, method, initial, submitLabel, onSaved, onCancel }) {
  const id = useId();
  const [entryDate, setEntryDate] = useState(initial.entryDate);
  const [body, setBody] = useState(initial.body);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const isEdit = method === 'PATCH';

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    if (!entryDate) {
      setError('Gözlem tarihini seçin.');
      return;
    }
    if (!body.trim()) {
      setError('Not metnini yazın.');
      return;
    }

    setBusy(true);
    try {
      await apiFetch(url, { method, body: { entryDate, body: body.trim() } });
      if (!isEdit) {
        setBody('');
        setEntryDate(todayLocal());
      }
      onSaved();
    } catch (err) {
      // 400 VALIDATION_ERROR, 403 when the link was removed meanwhile.
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className={`entry-form ${className}`.trim()}
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby={`${id}-title`}
      data-testid={TEST_IDS.entryForm}
    >
      <div className={isEdit ? 'entry-form-head' : 'card-head'}>
        <h2 id={`${id}-title`} className={isEdit ? 'visually-hidden' : undefined}>
          {title}
        </h2>
        {!isEdit && (
          <p className="muted">Gözlem tarihi ve notunuz ebeveyn ve diğer bağlı uzmanlar tarafından görülür.</p>
        )}
      </div>

      <div className={isEdit ? 'entry-form-fields' : 'card-body entry-form-fields'}>
        <label className="field entry-date-field">
          <span>Gözlem tarihi</span>
          <input
            type="date"
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
            data-testid={TEST_IDS.entryDate}
          />
        </label>

        {/* The counter sits outside the label so the field's name stays "Not". */}
        <div className="field">
          <label htmlFor={`${id}-body`}>Not</label>
          <textarea
            id={`${id}-body`}
            value={body}
            maxLength={MAX_ENTRY_LENGTH}
            rows={4}
            onChange={(e) => setBody(e.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={`${id}-count${error ? ` ${id}-error` : ''}`}
            autoFocus={isEdit}
            data-testid={TEST_IDS.entryBody}
          />
          <span id={`${id}-count`} className="muted entry-count">
            {body.length} / {MAX_ENTRY_LENGTH}
          </span>
        </div>

        {error && (
          <p id={`${id}-error`} className="form-error" role="alert" data-testid={TEST_IDS.entryError}>
            <WarningCircle size={18} weight="fill" aria-hidden="true" />
            {error}
          </p>
        )}

        <div className="entry-actions">
          {onCancel && (
            <button type="button" className="button" onClick={onCancel} disabled={busy}>
              Vazgeç
            </button>
          )}
          <button
            type="submit"
            className="button button-primary"
            disabled={busy}
            data-testid={TEST_IDS.saveEntry}
          >
            <NotePencil size={18} weight="bold" aria-hidden="true" />
            {busy ? 'Kaydediliyor' : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
