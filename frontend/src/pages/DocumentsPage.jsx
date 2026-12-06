
import { useEffect, useRef, useState } from 'react';
import {
  DownloadSimple,
  Eye,
  FileText,
  UploadSimple,
  CheckCircle,
} from '@phosphor-icons/react';

import {
  uploadDocument,
  downloadDocument,
} from '../api/documents.js';

import { useApi } from '../api/useApi.js';
import { ApiErrorState, PageLoading } from '../components/States.jsx';
import { useChild } from './ChildLayout.jsx';

const MAX_FILE_SIZE = 10 * 1024 * 1024;

const ALLOWED_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
];

const TYPE_LABELS = {
  'application/pdf': 'PDF',
  'image/png': 'PNG',
  'image/jpeg': 'JPEG',
};

function formatFileSize(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDocumentDate(value) {
  if (!value) return '-';

  const normalized = value.includes('T')
    ? value
    : `${value.replace(' ', 'T')}Z`;

  const date = new Date(normalized);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('tr-TR');
}

function validateFile(file) {
  if (!file) {
    return 'Lütfen bir dosya seçin.';
  }

  if (!ALLOWED_TYPES.includes(file.type)) {
    return 'Yalnızca PDF, PNG ve JPEG dosyaları yüklenebilir.';
  }

  if (file.size === 0) {
    return 'Boş dosya yüklenemez.';
  }

  if (file.size > MAX_FILE_SIZE) {
    return 'Dosya boyutu en fazla 10 MB olabilir.';
  }

  return null;
}

export default function DocumentsPage() {
  const { child } = useChild();

  return (
    <DocumentsContent
      key={child.id}
      childId={child.id}
    />
  );
}

function DocumentsContent({ childId }) {
  const path = `/api/children/${childId}/documents`;

  const { data, error, loading, reload } = useApi(path);

  const documents = Array.isArray(data?.documents)
  ? data.documents
  : Array.isArray(data)
    ? data
    : [];

  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [preview, setPreview] = useState(null);

  const fileInput = useRef(null);

  useEffect(() => {
    return () => {
      if (preview?.url) {
        URL.revokeObjectURL(preview.url);
      }
    };
  }, [preview]);

  async function handleUpload(event) {
    event.preventDefault();

    setNotice(null);
    setUploadError(null);

    const validationError = validateFile(file);

    if (validationError) {
      setUploadError(validationError);
      return;
    }

    setUploading(true);

    try {
      await uploadDocument(childId, file);

      setNotice('Belge başarıyla yüklendi.');
      setFile(null);

      if (fileInput.current) {
        fileInput.current.value = '';
      }

      reload();
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(document) {
    setBusyId(document.id);
    setActionError(null);

    try {
      const blob = await downloadDocument(
        childId,
        document.id
      );

      const url = URL.createObjectURL(blob);
      const link = window.document.createElement('a');

      link.href = url;
      link.download = document.originalName;

      window.document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handlePreview(document) {
    setBusyId(document.id);
    setActionError(null);

    try {
      const blob = await downloadDocument(
        childId,
        document.id
      );

      setPreview({
        name: document.originalName,
        mimeType: document.mimeType,
        url: URL.createObjectURL(blob),
      });
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="content-stack">

      <form
        className="card"
        onSubmit={handleUpload}
        aria-labelledby="upload-title"
        noValidate
      >
        <div className="card-head">
          <h2 id="upload-title">Belge yükle</h2>

          <p className="muted">
            PDF, PNG veya JPEG dosyası seçin.
            En fazla 10 MB.
          </p>
        </div>

        <div className="card-body add-form-row">
          <label className="field">
            <span>Dosya seç</span>

            <input
              ref={fileInput}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              disabled={uploading}
              onChange={(event) => {
                const selected =
                  event.target.files?.[0] ?? null;

                setFile(selected);
                setUploadError(null);
                setNotice(null);
              }}
              data-testid="document-file"
            />
          </label>

          <button
            type="submit"
            className="button button-primary"
            disabled={uploading}
            data-testid="document-upload"
          >
            <UploadSimple
              size={18}
              aria-hidden="true"
            />

            {uploading ? 'Yükleniyor...' : 'Yükle'}
          </button>
        </div>

        {uploadError && (
          <p className="form-error" role="alert">
            {uploadError}
          </p>
        )}
      </form>

      {notice && (
        <p className="form-success" role="status">
          <CheckCircle size={18} aria-hidden="true" />
          {notice}
        </p>
      )}

      <section
        className="card"
        aria-labelledby="documents-title"
      >
        <div className="card-head">
          <h2 id="documents-title">Yüklenen belgeler</h2>

          <p className="muted">
            Bu çocuğa ait gelişim raporları ve belgeler.
          </p>
        </div>

        {loading && <PageLoading />}

        {error && (
          <div className="card-body">
            <ApiErrorState
              error={error}
              onRetry={reload}
            />
          </div>
        )}

        {actionError && (
          <p className="form-error" role="alert">
            {actionError}
          </p>
        )}

        {!loading && !error && documents.length === 0 && (
          <p className="card-body muted">
            Henüz yüklenmiş belge yok.
          </p>
        )}

        {!error && documents.length > 0 && (
          <ul
            className="documents-list"
            data-testid="documents-list"
          >
            {documents.map((document) => (
              <li
                key={document.id}
                className="person document-row"
                data-testid="document-row"
              >
                <span className="avatar">
                  <FileText
                    size={24}
                    aria-hidden="true"
                  />
                </span>

                <div className="person-text">
                  <p className="person-name">
                    {document.originalName}
                  </p>

                  <p className="muted">
                    {TYPE_LABELS[document.mimeType]
                      ?? document.mimeType}
                    {' · '}
                    {formatFileSize(document.sizeBytes)}
                  </p>

                  <p className="muted">
                    Yükleyen: {document.uploadedBy?.name}
                    {' · '}
                    {formatDocumentDate(document.createdAt)}
                  </p>
                </div>

                <div className="document-actions">
                  <button
                    type="button"
                    className="button"
                    disabled={busyId !== null}
                    onClick={() => handlePreview(document)}
                    aria-label={`${document.originalName} görüntüle`}
                  >
                    <Eye size={18} aria-hidden="true" />
                    Görüntüle
                  </button>

                  <button
                    type="button"
                    className="button"
                    disabled={busyId !== null}
                    onClick={() => handleDownload(document)}
                    aria-label={`${document.originalName} indir`}
                  >
                    <DownloadSimple
                      size={18}
                      aria-hidden="true"
                    />
                    İndir
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {preview && (
        <section
          className="card"
          aria-labelledby="preview-title"
        >
          <div className="card-head">
            <h2 id="preview-title">{preview.name}</h2>

            <button
              type="button"
              className="button"
              onClick={() => setPreview(null)}
            >
              Önizlemeyi kapat
            </button>
          </div>

          <div className="card-body">
            {preview.mimeType.startsWith('image/') ? (
              <img
                className="document-preview-image"
                src={preview.url}
                alt={preview.name}
              />
            ) : (
              <iframe
                className="document-preview-pdf"
                src={preview.url}
                title={preview.name}
              />
            )}
          </div>
        </section>
      )}

    </div>
  );
}
