const express = require('express');
const multer = require('multer');
const fs = require('node:fs');

const { allowRelations } = require('../middleware/requireChildAccess');
const { sendError } = require('../errors');

const {
  createDocumentStorage,
  isAllowedFile,
  MAX_FILE_SIZE,
} = require('../services/documents');

function createDocumentsRouter({ db, uploadDir }) {
  const router = express.Router({ mergeParams: true });
  const storage = createDocumentStorage(uploadDir);

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_FILE_SIZE,
      files: 1,
      fields: 5,
      parts: 6,
    },
  });

  const columns = `
    d.id,
    d.child_id AS childId,
    d.original_name AS originalName,
    d.mime_type AS mimeType,
    d.size_bytes AS sizeBytes,
    d.created_at AS createdAt,
    u.id AS uploadedById,
    u.name AS uploadedByName
  `;

  const listDocuments = db.prepare(`
    SELECT ${columns}
    FROM documents d
    JOIN users u ON u.id = d.uploaded_by
    WHERE d.child_id = ?
    ORDER BY d.created_at DESC, d.id DESC
  `);

  const findDocument = db.prepare(`
    SELECT ${columns}, d.storage_path AS storagePath
    FROM documents d
    JOIN users u ON u.id = d.uploaded_by
    WHERE d.id = ? AND d.child_id = ?
  `);

  const insertDocument = db.prepare(`
    INSERT INTO documents (
      child_id,
      uploaded_by,
      original_name,
      mime_type,
      size_bytes,
      storage_path
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  function formatDocument(doc) {
    return {
      id: doc.id,
      childId: doc.childId,
      originalName: doc.originalName,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
      createdAt: doc.createdAt,
      uploadedBy: {
        id: doc.uploadedById,
        name: doc.uploadedByName,
      },
    };
  }

  // Only parents and linked specialists can access documents.
  router.use(allowRelations('parent', 'specialist'));

  // GET: list documents
  router.get('/', (req, res) => {
    const documents = listDocuments.all(req.child.id);
    return res.json(documents.map(formatDocument));
  });

  // POST: upload a document
  router.post('/', (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return sendError(
            res, 413, 'FILE_TOO_LARGE',
            'Dosya boyutu en fazla 10 MB olabilir.'
          );
        }

        return sendError(
          res, 400, 'INVALID_FILE',
          'Dosya yüklenemedi. Lütfen geçerli bir dosya seçin.'
        );
      }

      if (!isAllowedFile(req.file)) {
        return sendError(
          res, 400, 'INVALID_FILE',
          'Yalnızca PDF, PNG ve JPEG dosyaları yüklenebilir.'
        );
      }

      let storageName;

      try {
        storageName = storage.saveFile(req.file);

        const result = insertDocument.run(
          req.child.id,
          req.user.id,
          req.file.originalname,
          req.file.mimetype,
          req.file.size,
          storageName
        );

        const document = findDocument.get(
          result.lastInsertRowid,
          req.child.id
        );

        return res.status(201).json(formatDocument(document));
      } catch (error) {
        if (storageName) {
          storage.removeFile(storageName);
        }

        return next(error);
      }
    });
  });

  // GET: download a document
  router.get('/:documentId/download', (req, res) => {
    const documentId = Number(req.params.documentId);

    if (!Number.isSafeInteger(documentId) || documentId <= 0) {
      return sendError(
        res, 404, 'DOCUMENT_NOT_FOUND',
        'Belge bulunamadı.'
      );
    }

    const document = findDocument.get(
      documentId,
      req.child.id
    );

    if (!document) {
      return sendError(
        res, 404, 'DOCUMENT_NOT_FOUND',
        'Belge bulunamadı.'
      );
    }

    const filePath = storage.getPath(document.storagePath);

    if (!fs.existsSync(filePath)) {
      return sendError(
        res, 404, 'FILE_NOT_FOUND',
        'Belge dosyası bulunamadı.'
      );
    }

    res.setHeader('Content-Type', document.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');

    return res.download(filePath, document.originalName);
  });

  return router;
}

module.exports = { createDocumentsRouter };
