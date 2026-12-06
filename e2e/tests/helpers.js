
const { expect } = require('@playwright/test');

const PASSWORD = 'Demo1234!';
const CHILD_NAME = 'Ege Örnek';

async function login(page, email) {
  await page.goto('/login');
  await page.getByTestId('login-email').fill(email);
  await page.getByTestId('login-password').fill(PASSWORD);
  await page.getByTestId('login-submit').click();

  if (email === 'child@demo.test') {
    await expect(page).toHaveURL(/\/my-tasks$/);
  } else {
    await expect(page).toHaveURL(/\/children$/);
  }
}

async function openChild(page) {
  await page.getByTestId('child-card')
    .filter({ hasText: CHILD_NAME })
    .click();

  await expect(page.getByTestId('child-name'))
    .toHaveText(CHILD_NAME);

  const match = new URL(page.url()).pathname
    .match(/\/children\/(\d+)/);

  expect(match).not.toBeNull();

  return match[1];
}

async function authHeaders(page) {
  const token = await page.evaluate(() =>
    localStorage.getItem('seng383.token')
  );

  expect(token).toBeTruthy();

  return {
    Authorization: `Bearer ${token}`,
  };
}

module.exports = {
  login,
  openChild,
  authHeaders,
  CHILD_NAME,
};
