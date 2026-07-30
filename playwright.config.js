import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  // API-тесты независимы друг от друга и чистят за собой данные,
  // поэтому безопасно гонять параллельно
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Публичный стенд иногда отвечает медленно — один ретрай в CI,
  // но не локально: локально флак должен быть виден сразу
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
  ],
  use: {
    baseURL: process.env.API_BASE_URL ?? 'https://api.restful-api.dev',
    extraHTTPHeaders: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    // Логи запросов при падении — без них разбор API-теста превращается в гадание
    trace: 'retain-on-failure',
  },
  timeout: 30_000,
  expect: { timeout: 10_000 },
});
