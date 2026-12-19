const { test, expect } = require('@playwright/test');
const { login, openChild, authHeaders } = require('./helpers');

// M6 – Documents (FR-M6-01 – FR-M6-04).
// A real 1×1 PNG, so the upload passes the server's file check.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);
// A new name on every attempt: a CI retry runs on the same database, where
// the upload of the failed attempt is still listed.
const fileNameFor = (testInfo) => `e2e-gelisim-raporu-${testInfo.retry}.png`;

async function openDocuments(page) {
  const childId = await openChild(page);
  await page.getByTestId('child-nav')
    .getByRole('link', { name: 'Belgeler' })
    .click();
  await expect(page.getByRole('heading', { name: 'Belge yükle' }))
    .toBeVisible();
  return childId;
}

test('M6 - parent uploads, views and downloads a document; a linked specialist sees it', async ({ page }, testInfo) => {
  const FILE_NAME = fileNameFor(testInfo);
  await login(page, 'parent@demo.test');
  const childId = await openDocuments(page);

  // A file type that is not allowed is refused before upload.
  await page.getByTestId('document-file').setInputFiles({
    name: 'notlar.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('düz metin'),
  });
  await page.getByTestId('document-upload').click();
  await expect(page.getByRole('alert'))
    .toHaveText('Yalnızca PDF, PNG ve JPEG dosyaları yüklenebilir.');

  // The API refuses it too, even when the page check is skipped.
  const refused = await page.request.post(`/api/children/${childId}/documents`, {
    headers: await authHeaders(page),
    multipart: {
      file: { name: 'notlar.txt', mimeType: 'text/plain', buffer: Buffer.from('düz metin') },
    },
  });
  expect(refused.status()).toBe(400);
  expect((await refused.json()).error.code).toBe('INVALID_FILE');

  // Upload a PNG.
  await page.getByTestId('document-file').setInputFiles({
    name: FILE_NAME,
    mimeType: 'image/png',
    buffer: PNG,
  });
  await page.getByTestId('document-upload').click();

  // The list reloads after the upload, so its loading status can be on the
  // page at the same time as the success message.
  await expect(page.getByRole('status').filter({ hasText: 'Belge başarıyla yüklendi.' }))
    .toBeVisible();
  const row = page.getByTestId('document-row').filter({ hasText: FILE_NAME });
  await expect(row).toBeVisible();
  await expect(row).toContainText('PNG');
  await expect(row).toContainText('Yükleyen: Deniz Örnek');

  // View it in the page.
  await row.getByRole('button', { name: `${FILE_NAME} görüntüle` }).click();
  await expect(page.getByRole('heading', { name: FILE_NAME })).toBeVisible();
  await expect(page.getByRole('img', { name: FILE_NAME })).toBeVisible();
  await page.getByRole('button', { name: 'Önizlemeyi kapat' }).click();
  await expect(page.getByRole('img', { name: FILE_NAME })).toHaveCount(0);

  // Download it with its original name.
  const downloadPromise = page.waitForEvent('download');
  await row.getByRole('button', { name: `${FILE_NAME} indir` }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe(FILE_NAME);

  // A linked specialist sees the same document.
  await page.getByTestId('logout-button').click();
  await login(page, 'teacher@demo.test');
  await openDocuments(page);
  await expect(page.getByTestId('document-row').filter({ hasText: FILE_NAME }))
    .toBeVisible();

  // The child has no access to documents.
  await page.getByTestId('logout-button').click();
  await login(page, 'child@demo.test');
  const childList = await page.request.get(`/api/children/${childId}/documents`, {
    headers: await authHeaders(page),
  });
  expect(childList.status()).toBe(403);
});
