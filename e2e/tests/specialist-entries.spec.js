const { test, expect } = require('@playwright/test');
const { login, openChild } = require('./helpers');

// M5 – Specialist entries (FR-M5-01 – FR-M5-04).
// The entry is dated 1 December, outside the seeded week of 16 November
// that the summary test counts.
const FIRST_TEXT = 'E2E: Renkleri yardımsız sıraladı.';
const EDITED_TEXT = 'E2E: Renkleri ve şekilleri yardımsız sıraladı.';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 3, 12, 0, 0));
});

async function openEntries(page) {
  await openChild(page);
  await page.getByTestId('child-nav')
    .getByRole('link', { name: 'Notlar' })
    .click();
  await expect(page.getByRole('heading', { name: 'Uzman notları' }))
    .toBeVisible();
}

const entryRow = (page, text) =>
  page.getByTestId('entry-row').filter({ hasText: text });

test('M5 - linked specialist writes and edits a note, the parent reads it', async ({ page }) => {
  await login(page, 'teacher@demo.test');
  await openEntries(page);

  const form = page.getByTestId('entry-form');

  // An empty note is refused.
  await form.getByTestId('entry-date').fill('2026-12-01');
  await form.getByTestId('save-entry').click();
  await expect(form.getByTestId('entry-error')).toBeVisible();

  // Write a dated note.
  await form.getByTestId('entry-body').fill(FIRST_TEXT);
  await form.getByTestId('save-entry').click();

  await expect(page.getByRole('status').filter({ hasText: 'Not kaydedildi.' })).toBeVisible();
  const row = entryRow(page, FIRST_TEXT);
  await expect(row).toBeVisible();
  await expect(row).toContainText('Selin Öğretmen');
  await expect(row).toContainText('1 Aralık 2026');
  await expect(row).not.toContainText('Düzenlendi');

  // The teacher may edit only her own notes, not the psychologist's.
  await expect(
    page.getByTestId('entry-row')
      .filter({ hasText: 'Murat Psikolog' })
      .getByTestId('edit-entry')
  ).toHaveCount(0);

  await row.getByTestId('edit-entry').click();
  const editForm = page.getByTestId('entry-row').getByTestId('entry-form');
  await editForm.getByTestId('entry-body').fill(EDITED_TEXT);
  await editForm.getByTestId('save-entry').click();

  await expect(page.getByRole('status').filter({ hasText: 'Not güncellendi.' })).toBeVisible();
  const edited = entryRow(page, EDITED_TEXT);
  await expect(edited).toBeVisible();
  await expect(edited).toContainText('Düzenlendi');
  await expect(entryRow(page, FIRST_TEXT)).toHaveCount(0);

  // The parent reads the edited note but cannot write or edit notes.
  await page.getByTestId('logout-button').click();
  await login(page, 'parent@demo.test');
  await openEntries(page);

  await expect(entryRow(page, EDITED_TEXT)).toContainText('Düzenlendi');
  await expect(page.getByTestId('entry-form')).toHaveCount(0);
  await expect(page.getByTestId('edit-entry')).toHaveCount(0);
});
