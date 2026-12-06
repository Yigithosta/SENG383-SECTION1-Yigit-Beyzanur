
const { test, expect } = require('@playwright/test');
const {
  login,
  openChild,
  authHeaders,
  CHILD_NAME,
} = require('./helpers');

test('Flow 1 - parent links and unlinks a specialist with access control', async ({
  page,
  browser,
}) => {
  const doctorContext = await browser.newContext();
  const doctorPage = await doctorContext.newPage();

  let specialistsPath;
  let parentHeaders;

  try {
    await login(page, 'parent@demo.test');
    const childId = await openChild(page);

    const childPath = `/api/children/${childId}`;
    specialistsPath = `${childPath}/specialists`;
    parentHeaders = await authHeaders(page);

    await login(doctorPage, 'doctor@demo.test');
    const doctorHeaders = await authHeaders(doctorPage);

    // Initially the doctor has no access.
    const deniedBefore = await doctorPage.request.get(
      childPath,
      { headers: doctorHeaders }
    );

    expect(deniedBefore.status()).toBe(403);

    await page.getByTestId('child-nav')
      .getByRole('link', { name: 'Uzmanlar' })
      .click();

    const doctorRow = page.getByTestId('specialist-row')
      .filter({ hasText: 'doctor@demo.test' });

    await expect(
      page.getByTestId('specialist-row')
        .filter({ hasText: 'teacher@demo.test' })
    ).toBeVisible();

    await expect(doctorRow).toHaveCount(0);

    // Parent links the doctor through the real UI.
    await page.getByTestId('specialist-email')
      .fill('doctor@demo.test');

    await page.getByTestId('add-specialist').click();

    await expect(doctorRow).toBeVisible();

    // The same authenticated doctor now has access.
    const allowed = await doctorPage.request.get(
      childPath,
      { headers: doctorHeaders }
    );

    expect(allowed.status()).toBe(200);

    await doctorPage.reload();

    await expect(
      doctorPage.getByTestId('child-card')
        .filter({ hasText: CHILD_NAME })
    ).toBeVisible();

    await openChild(doctorPage);

    // Parent removes the specialist and confirms.
    await doctorRow.getByTestId('remove-specialist').click();
    await page.getByTestId('confirm-remove').click();

    await expect(doctorRow).toHaveCount(0);

    // Revocation must take effect even with the existing JWT.
    const deniedAfter = await doctorPage.request.get(
      childPath,
      { headers: doctorHeaders }
    );

    expect(deniedAfter.status()).toBe(403);

    await doctorPage.goto('/children');

    await expect(
      doctorPage.getByRole('heading', {
        name: 'Bağlı olduğum çocuklar',
      })
    ).toBeVisible();
        await doctorPage.goto('/children');

    await expect(
      doctorPage.getByRole('heading', {
        name: 'Bağlı olduğum çocuklar',
        exact: true,
      })
    ).toBeVisible();

    await expect(
      doctorPage.getByRole('heading', {
        name: 'Henüz bağlı bir çocuk yok',
        exact: true,
      })
    ).toBeVisible();

    await expect(
      doctorPage.getByTestId('child-card')
        .filter({ hasText: CHILD_NAME })
    ).toHaveCount(0);
    await expect(
      doctorPage.getByTestId('child-card')
        .filter({ hasText: CHILD_NAME })
    ).toHaveCount(0);
  } finally {
    // Restore the seed state if an assertion fails.
    try {
      if (specialistsPath && parentHeaders) {
        const response = await page.request.get(
          specialistsPath,
          { headers: parentHeaders }
        );

        if (response.ok()) {
          const { specialists } = await response.json();

          const doctor = specialists.find(
            (item) => item.email === 'doctor@demo.test'
          );

          if (doctor) {
            await page.request.delete(
              `${specialistsPath}/${doctor.id}`,
              { headers: parentHeaders }
            );
          }
        }
      }
    } finally {
      await doctorContext.close();
    }
  }
});
