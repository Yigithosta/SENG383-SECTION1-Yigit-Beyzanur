
const { test, expect } = require('@playwright/test');
const { randomUUID } = require('node:crypto');
const {
  login,
  openChild,
  authHeaders,
} = require('./helpers');

test('Flow 2 - parent assigns a task and child completes it', async ({
  page,
  browser,
}) => {
  const childContext = await browser.newContext();
  const doctorContext = await browser.newContext();

  const childPage = await childContext.newPage();
  const doctorPage = await doctorContext.newPage();

  const title = `E2E Dil Gorevi ${randomUUID().slice(0, 8)}`;
  const description = 'Sentetik test: kisa bir hikaye anlat.';

  try {
    await login(page, 'parent@demo.test');
    const childId = await openChild(page);

    const tasksPath = `/api/children/${childId}/tasks`;

    await page.getByTestId('child-nav')
      .getByRole('link', { name: 'Görevler', exact: true })
      .click();

    await page.getByLabel('Başlık').fill(title);
    await page.getByLabel('Açıklama').fill(description);
    await page.getByLabel('Gelişim alanı')
      .selectOption('language');

    // Different week from the statistics test.
    await page.getByLabel('Bitiş tarihi')
      .fill('2026-12-14');

    await page.getByRole('button', {
      name: 'Görev Ata',
      exact: true,
    }).click();

    const parentTask = page
      .getByRole('region', { name: 'Atanan görevler' })
      .getByRole('listitem')
      .filter({ hasText: title });

    await expect(parentTask).toBeVisible();
    await expect(parentTask).toContainText('Bekliyor');

    // Find the actual persisted task.
    const parentHeaders = await authHeaders(page);

    const taskResponse = await page.request.get(
      tasksPath,
      { headers: parentHeaders }
    );

    expect(taskResponse.status()).toBe(200);

    const tasks = await taskResponse.json();
    const task = tasks.find((item) => item.title === title);

    expect(task).toBeTruthy();

    // Unlinked specialist cannot read or complete it.
    await login(doctorPage, 'doctor@demo.test');
    const doctorHeaders = await authHeaders(doctorPage);

    const forbiddenRead = await doctorPage.request.get(
      tasksPath,
      { headers: doctorHeaders }
    );

    expect(forbiddenRead.status()).toBe(403);

    const forbiddenUpdate = await doctorPage.request.patch(
      `${tasksPath}/${task.id}/complete`,
      { headers: doctorHeaders }
    );

    expect(forbiddenUpdate.status()).toBe(403);

    // Child sees the assigned task and completes it.
    await login(childPage, 'child@demo.test');

    const childTask = childPage
      .getByRole('listitem')
      .filter({ hasText: title });

    await expect(childTask).toBeVisible();

    await childTask.getByRole('button', {
      name: 'Tamamladım',
    }).click();

    await expect(childTask)
      .toContainText('Tamamlandı');

    await expect(
      childTask.getByRole('button', {
        name: 'Tamamladım',
      })
    ).toHaveCount(0);

    // Parent sees the persisted completion status.
    await page.reload();

    await expect(parentTask).toBeVisible();
    await expect(parentTask).toContainText('Tamamlandı');
    await expect(parentTask).not.toContainText('Bekliyor');

    const updatedResponse = await page.request.get(
      tasksPath,
      { headers: parentHeaders }
    );

    expect(updatedResponse.status()).toBe(200);

    const updatedTasks = await updatedResponse.json();
    const updatedTask = updatedTasks.find(
      (item) => item.id === task.id
    );

    expect(updatedTask.status).toBe('completed');
    expect(updatedTask.completedAt).toBeTruthy();
  } finally {
    await childContext.close();
    await doctorContext.close();
  }
});
