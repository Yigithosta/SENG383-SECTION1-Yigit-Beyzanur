const { test, expect } = require('@playwright/test');
const { login, openChild } = require('./helpers');

// M3 – Weekly schedule (FR-M3-01 – FR-M3-04).
// The event is added in the week of 30 November, so the seeded week of
// 16 November that the summary test counts stays unchanged.
const EVENT_TITLE = 'E2E kütüphane ziyareti';

test.beforeEach(async ({ page }) => {
  // Thursday 3 December 2026: "this week" is 30 November – 6 December.
  await page.clock.setFixedTime(new Date(2026, 11, 3, 12, 0, 0));
});

test('M3 - parent adds an event, sees it in the week and the child reads it', async ({ page }) => {
  await login(page, 'parent@demo.test');
  await openChild(page);

  await page.getByTestId('child-nav')
    .getByRole('link', { name: 'Haftalık takvim' })
    .click();

  const schedule = page.getByRole('region', { name: 'Haftalık takvim' });
  await expect(schedule.locator('.schedule-week'))
    .toHaveText('30 Kasım – 6 Aralık 2026');

  const form = page.locator('form.schedule-form');

  // An end before the start is refused by the API and nothing is added.
  await form.getByLabel('Başlık').fill(EVENT_TITLE);
  await form.getByLabel('Başlangıç').fill('2026-12-03T10:00');
  await form.getByLabel('Bitiş').fill('2026-12-03T09:00');
  await form.getByRole('button', { name: 'Etkinlik Ekle' }).click();

  await expect(form.getByRole('alert'))
    .toHaveText('Bitiş zamanı başlangıçtan önce olamaz.');
  await expect(page.getByText(EVENT_TITLE, { exact: true })).toHaveCount(0);

  await form.getByLabel('Bitiş').fill('2026-12-03T11:30');
  await form.getByRole('button', { name: 'Etkinlik Ekle' }).click();

  // The new event appears under its own day with its times.
  const thursday = page.locator('.schedule-day')
    .filter({ has: page.getByRole('heading', { name: /3 Ara/ }) });

  await expect(thursday.locator('.schedule-event'))
    .toContainText(EVENT_TITLE);
  await expect(thursday.locator('.schedule-event').filter({ hasText: EVENT_TITLE }))
    .toContainText('10:00 – 11:30');
  await expect(form.getByLabel('Başlık')).toHaveValue('');

  // Week navigation: the event belongs to this week only.
  await page.getByRole('button', { name: 'Sonraki hafta' }).click();
  await expect(schedule.locator('.schedule-week'))
    .toHaveText('7 – 13 Aralık 2026');
  await expect(page.getByText(EVENT_TITLE, { exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Önceki hafta' }).click();
  await expect(page.getByText(EVENT_TITLE, { exact: true })).toBeVisible();

  // The child sees the same event in a read-only schedule.
  await page.getByTestId('logout-button').click();
  await login(page, 'child@demo.test');

  await page.getByRole('link', { name: 'Haftalık takvim' }).click();
  await expect(page).toHaveURL(/\/my-schedule$/);

  await expect(page.getByText(EVENT_TITLE, { exact: true })).toBeVisible();
  await expect(page.locator('form.schedule-form')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Etkinlik Ekle' })).toHaveCount(0);
});
