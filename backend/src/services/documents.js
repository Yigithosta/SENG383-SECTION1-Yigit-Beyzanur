const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const UPLOAD_DIR = path.resolve(__dirname, '../../uploads');
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const ALLOWED_TYPES = new Map([
  ['application/pdf', '.pdf'],
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
]);

function isAllowedFile(file) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    return false;
  }

  const { buffer, mimetype } = file;

  if (buffer.length === 0 || buffer.length > MAX_FILE_SIZE) {
    return false;
  }

  if (mimetype === 'application/pdf') {
    return buffer.subarray(0, 5).toString() === '%PDF-';
  }

  if (mimetype === 'image/png') {
    return buffer.subarray(0, 8).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    );
  }

  if (mimetype === 'image/jpeg') {
    return buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;
  }

  return false;
}

function createDocumentStorage(uploadDir = UPLOAD_DIR) {
  const root = path.resolve(uploadDir);

  function getPath(storageName) {
    if (!/^[a-f0-9-]{36}\.(pdf|png|jpg)$/.test(storageName)) {
      throw new Error('Invalid document storage name.');
    }

    return path.join(root, storageName);
  }

  function saveFile(file) {
    if (!isAllowedFile(file)) {
      throw new Error('Invalid document file.');
    }

    fs.mkdirSync(root, { recursive: true });

    const storageName =
      randomUUID() + ALLOWED_TYPES.get(file.mimetype);

    fs.writeFileSync(getPath(storageName), file.buffer, {
      flag: 'wx',
    });

    return storageName;
  }

  function removeFile(storageName) {
    fs.rmSync(getPath(storageName), { force: true });
  }

  return { saveFile, getPath, removeFile };
}

module.exports = {
  createDocumentStorage,
  isAllowedFile,
  ALLOWED_TYPES,
  MAX_FILE_SIZE,
};
