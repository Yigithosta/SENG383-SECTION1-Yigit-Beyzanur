
const { test, expect } = require('@playwright/test');
const {
  login,
  openChild,
} = require('./helpers');

test('Flow 3 - parent reviews weekly statistics and generates AI summary', async ({
  page,
}) => {
  await login(page, 'parent@demo.test');
  const childId = await openChild(page);

  // Keep week navigation deterministic on any test date.
  await page.clock.setFixedTime(
    new Date(2026, 10, 23, 12, 0, 0)
  );

  await page.getByTestId('child-nav')
    .getByRole('link', { name: 'İstatistikler' })
    .click();

  // Select the week containing the seeded task data.
  await page.getByTestId('stats-date')
    .fill('2026-11-16');

  await expect(page.getByTestId('stats-week'))
    .toHaveText('16 – 22 Kasım 2026');

  await expect(page.getByTestId('stats-total'))
    .toHaveText('6');

  await expect(page.getByTestId('stats-completed'))
    .toHaveText('3');

  await expect(page.getByTestId('stats-pending'))
    .toHaveText('3');

  await expect(page.getByTestId('stats-overall-rate'))
    .toHaveText('%50');

  const expectedAreas = [
    ['language', 50, '1/2 görev'],
    ['motor', 0, '0/1 görev'],
    ['cognitive', 0, '0/1 görev'],
    ['social_emotional', 100, '1/1 görev'],
    ['self_care', 100, '1/1 görev'],
  ];

  await expect(
    page.getByTestId('stats-area-list')
      .getByRole('listitem')
  ).toHaveCount(5);

  for (const [area, rate, count] of expectedAreas) {
    const areaRow = page.getByTestId(`stats-area-${area}`);

    await expect(areaRow).toContainText(count);
    await expect(areaRow).toContainText(`%${rate}`);

    await expect(areaRow.getByRole('progressbar'))
      .toHaveAttribute('aria-valuenow', String(rate));
  }

  // Changing the week must refresh the statistics.
  await page.getByTestId('stats-date')
    .fill('2026-11-23');

  await expect(page.getByTestId('stats-empty'))
    .toBeVisible();

  await expect(page.getByTestId('stats-total'))
    .toHaveText('0');

  await page.getByTestId('stats-date')
    .fill('2026-11-16');

  await expect(page.getByTestId('stats-overall-rate'))
    .toHaveText('%50');

  // Generate the summary for the same seeded week.
  await page.getByTestId('child-nav')
    .getByRole('link', { name: 'Haftalık özet' })
    .click();

  await page.getByRole('button', {
    name: 'Önceki hafta',
  }).click();

  await expect(page.getByTestId('summary-week'))
    .toHaveText('16 – 22 Kasım 2026');

  await page.getByTestId('generate-summary').click();

  const summary = page.getByTestId('summary-card');

  await expect(summary).toBeVisible();

  await expect(summary.getByTestId('ai-label'))
    .toContainText('AI-generated');

  // Assert the deterministic mock output from real records.
  await expect(summary)
    .toContainText('Bu hafta 4 etkinlik planlandı.');

  await expect(summary)
    .toContainText('6 görevin 3 tanesi tamamlandı.');

  await expect(summary)
    .toContainText('Uzmanlar 2 gözlem notu yazdı.');

  await expect(summary)
    .toContainText('sorularınızı bağlı uzmanlarla konuşabilirsiniz');

  await expect(summary)
    .toContainText('Bu metin test modunda oluşturulmuştur.');

  // Human decision-making and AI safety disclaimer.
  await expect(
    page.getByText(
      'Özet yalnızca bir öneridir;',
      { exact: false }
    )
  ).toBeVisible();

  await expect(
    page.getByText(
      'teşhis veya tedavi önerisi içermez',
      { exact: false }
    )
  ).toBeVisible();

  // Appendix A.2: the parent marks the summary as helpful (SCRUM-60).
  await summary.getByTestId('summary-helpful').click();

  await expect(summary.getByTestId('summary-feedback-sent'))
    .toContainText('yararlı');

  // Source records must be available as real links.
  const sources = summary.getByTestId('summary-sources');

  await expect(sources).toBeVisible();
  await expect(sources.getByRole('link')).toHaveCount(12);

  const eventLinks = sources.locator(
    `a[href="/children/${childId}/schedule?week=2026-11-16"]`
  );

  const taskLinks = sources.locator(
    `a[href="/children/${childId}/tasks"]`
  );

  const entryLinks = sources.locator(
    `a[href="/children/${childId}/entries"]`
  );

  await expect(eventLinks).toHaveCount(4);
  await expect(taskLinks).toHaveCount(6);
  await expect(entryLinks).toHaveCount(2);

  // Follow a source link to the actual weekly schedule.
  await eventLinks.first().click();

  await expect(page).toHaveURL(
    /\/schedule\?week=2026-11-16$/
  );

  await expect(
    page.getByText('Haftalık planlama', { exact: true })
  ).toBeVisible();
});
