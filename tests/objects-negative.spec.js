import { test, expect } from '@playwright/test';
import { OBJECTS, buildObject, cleanup } from './helpers/api-client.js';

/**
 * Негативные сценарии и проверки контракта.
 *
 * Тесты, помеченные test.fail(), фиксируют подтверждённые дефекты:
 * они проверяют КОРРЕКТНОЕ поведение и падают, пока дефект не исправлен.
 * Прогон при этом остаётся зелёным — а когда баг починят, тест начнёт
 * падать с сообщением «expected to fail, but passed», и его нужно будет
 * перевести в обычный. Это защищает от молчаливой регрессии в обе стороны.
 *
 * Подробности — в docs/api-bug-reports.md
 */
test.describe('Objects API — негативные сценарии', () => {
  test('API-101: GET несуществующего id возвращает 404 с описанием ошибки', async ({ request }) => {
    const response = await request.get(`${OBJECTS}/ff0000000000000000000000deadbeef`);

    expect(response.status()).toBe(404);

    const body = await response.json();
    expect(body).toHaveProperty('error');
    expect(body.error).toContain('was not found');
  });

  test('API-102: PUT по несуществующему id возвращает 404, объект не создаётся', async ({ request }) => {
    const response = await request.put(`${OBJECTS}/ff0000000000000000000000deadbeef`, {
      data: { name: 'ghost' },
    });

    expect(response.status()).toBe(404);

    const body = await response.json();
    expect(body.error).toContain("doesn't exist");
  });

  test('API-103: DELETE по несуществующему id возвращает 404', async ({ request }) => {
    const response = await request.delete(`${OBJECTS}/ff0000000000000000000000deadbeef`);

    expect(response.status()).toBe(404);

    const body = await response.json();
    expect(body.error).toContain("doesn't exist");
  });

  test('API-104: POST с некорректным JSON возвращает 400', async ({ request }) => {
    const response = await request.post(OBJECTS, {
      headers: { 'Content-Type': 'application/json' },
      data: '{ это не JSON }',
    });

    expect(response.status()).toBe(400);

    const body = await response.json();
    expect(body.error).toBe('Invalid request body');
  });

  test('API-105: неподдерживаемый HTTP-метод возвращает 405', async ({ request }) => {
    const response = await request.fetch(OBJECTS, { method: 'TRACE' });
    expect(response.status()).toBe(405);
  });

  // ───────────────────────── Подтверждённые дефекты ─────────────────────────

  test.fail(
    'API-106: POST должен возвращать 201 Created — BUG-API-001',
    async ({ request }) => {
      const response = await request.post(OBJECTS, { data: buildObject() });
      const body = await response.json();
      await cleanup(request, body.id);

      // Фактически возвращается 200 OK. По RFC 9110 создание ресурса — 201 Created
      expect(response.status()).toBe(201);
    },
  );

  test.fail(
    'API-107: POST с пустым name должен отклоняться — BUG-API-002',
    async ({ request }) => {
      const response = await request.post(OBJECTS, { data: { name: '' } });
      const body = await response.json();
      await cleanup(request, body.id);

      // Фактически создаётся объект с пустым именем и статусом 200
      expect(response.status()).toBe(400);
    },
  );

  test.fail(
    'API-108: POST без обязательного поля name должен отклоняться — BUG-API-003',
    async ({ request }) => {
      const response = await request.post(OBJECTS, { data: { data: { year: 2025 } } });
      const body = await response.json();
      await cleanup(request, body.id);

      // Фактически создаётся объект с name = null и статусом 200
      expect(response.status()).toBe(400);
    },
  );

  test.fail(
    'API-109: POST с отрицательной ценой должен отклоняться — BUG-API-004',
    async ({ request }) => {
      const response = await request.post(OBJECTS, {
        data: { name: 'Negative price check', data: { price: -500 } },
      });
      const body = await response.json();
      await cleanup(request, body.id);

      // Фактически объект создаётся с price = -500
      expect(response.status()).toBe(400);
    },
  );

  // ───────────────── Проверки безопасности на уровне контракта ─────────────────

  test('API-110: HTML-разметка в name сохраняется как данные, а не как код', async ({ request }) => {
    const payload = { name: '<script>alert(1)</script>' };
    const response = await request.post(OBJECTS, { data: payload });
    const body = await response.json();

    try {
      expect(response.status()).toBe(200);
      // Значение возвращается без изменений и с типом application/json —
      // выполнение скрипта возможно только при небезопасном рендеринге на клиенте.
      // Экранирование на выводе — зона ответственности фронтенда, здесь фиксируем контракт бэкенда.
      expect(body.name).toBe(payload.name);
      expect(response.headers()['content-type']).toContain('application/json');
    } finally {
      await cleanup(request, body.id);
    }
  });

  // ───────────── Граница длины поля name: найдена анализом границ ─────────────

  test('API-111: name длиной 255 символов принимается — верхняя граница', async ({ request }) => {
    const response = await request.post(OBJECTS, { data: { name: 'A'.repeat(255) } });
    const body = await response.json();

    try {
      expect(response.status()).toBe(200);
      expect(body.name).toHaveLength(255);
    } finally {
      await cleanup(request, body?.id);
    }
  });

  test.fail(
    'API-112: name длиной 256 символов не должен вызывать 500 — BUG-API-005',
    async ({ request }) => {
      const response = await request.post(OBJECTS, { data: { name: 'A'.repeat(256) } });

      // Фактически сервер отвечает 500 Internal Server Error.
      // Ожидается 400 Bad Request с описанием ограничения длины —
      // ошибка БД не должна протекать наружу как 5xx.
      expect(response.status()).toBe(400);
    },
  );

  test.fail(
    'API-113: name длиной 10 000 символов не должен вызывать 500 — BUG-API-005',
    async ({ request }) => {
      const response = await request.post(OBJECTS, { data: { name: 'A'.repeat(10_000) } });

      // Допустимо 400 Bad Request или 413 Payload Too Large, но не 5xx
      expect(response.status()).toBeLessThan(500);
    },
  );
});
