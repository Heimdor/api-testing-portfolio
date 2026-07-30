import { test, expect } from '@playwright/test';
import {
  OBJECTS,
  buildObject,
  createObject,
  getObject,
  cleanup,
} from './helpers/api-client.js';

/**
 * Позитивные сценарии CRUD.
 * Каждый тест создаёт свои данные и удаляет их в afterEach —
 * тесты не зависят от порядка выполнения и от состояния стенда.
 */
test.describe('Objects API — CRUD', () => {
  let createdId;

  test.afterEach(async ({ request }) => {
    await cleanup(request, createdId);
    createdId = undefined;
  });

  test('API-001: GET /objects возвращает непустой список объектов', async ({ request }) => {
    const response = await request.get(OBJECTS);

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/json');

    const body = await response.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);

    // Контракт: у каждого элемента списка есть непустые id и name
    for (const item of body) {
      expect(item).toHaveProperty('id');
      expect(item).toHaveProperty('name');
      expect(typeof item.id).toBe('string');
      expect(item.id).not.toBe('');
    }
  });

  test('API-002: GET /objects/{id} возвращает объект по существующему id', async ({ request }) => {
    const response = await request.get(`${OBJECTS}/1`);

    expect(response.status()).toBe(200);

    const body = await response.json();
    expect(body.id).toBe('1');
    expect(body.name).toBeTruthy();
  });

  test('API-003: POST /objects создаёт объект и возвращает присвоенный id', async ({ request }) => {
    const payload = buildObject();
    const { response, body } = await createObject(request, payload);
    createdId = body.id;

    expect(response.status()).toBe(200);
    expect(body.id).toBeTruthy();
    expect(body.name).toBe(payload.name);
    expect(body.data).toEqual(payload.data);
    // Сервер проставляет метку времени создания
    expect(body).toHaveProperty('createdAt');
  });

  test('API-004: созданный объект доступен по GET — проверка сквозной консистентности', async ({ request }) => {
    const { body: created, payload } = await createObject(request);
    createdId = created.id;

    const { response, body: fetched } = await getObject(request, created.id);

    expect(response.status()).toBe(200);
    expect(fetched.id).toBe(created.id);
    expect(fetched.name).toBe(payload.name);
    expect(fetched.data).toEqual(payload.data);
  });

  test('API-005: PUT /objects/{id} полностью заменяет объект', async ({ request }) => {
    const { body: created } = await createObject(request);
    createdId = created.id;

    const updated = {
      name: 'QA Portfolio Object — updated via PUT',
      data: { year: 2026, price: 1899.5 },
    };

    const response = await request.put(`${OBJECTS}/${created.id}`, { data: updated });
    expect(response.status()).toBe(200);

    const body = await response.json();
    expect(body.name).toBe(updated.name);
    expect(body.data).toEqual(updated.data);
    expect(body).toHaveProperty('updatedAt');

    // Изменения действительно сохранены, а не только отражены в ответе
    const { body: fetched } = await getObject(request, created.id);
    expect(fetched.name).toBe(updated.name);
    expect(fetched.data.price).toBe(1899.5);
  });

  test('API-006: PATCH /objects/{id} меняет только переданное поле', async ({ request }) => {
    const { body: created, payload } = await createObject(request);
    createdId = created.id;

    const response = await request.patch(`${OBJECTS}/${created.id}`, {
      data: { name: 'QA Portfolio Object — patched' },
    });
    expect(response.status()).toBe(200);

    const { body: fetched } = await getObject(request, created.id);
    expect(fetched.name).toBe('QA Portfolio Object — patched');
    // Ключевая проверка PATCH: непереданные поля не затёрты
    expect(fetched.data).toEqual(payload.data);
  });

  test('API-007: DELETE /objects/{id} удаляет объект, повторный GET отдаёт 404', async ({ request }) => {
    const { body: created } = await createObject(request);

    const deleteResponse = await request.delete(`${OBJECTS}/${created.id}`);
    expect(deleteResponse.status()).toBe(200);

    const deleteBody = await deleteResponse.json();
    expect(deleteBody.message).toContain('has been deleted');

    const getResponse = await request.get(`${OBJECTS}/${created.id}`);
    expect(getResponse.status()).toBe(404);
  });

  test('API-008: время ответа GET /objects укладывается в 2 секунды', async ({ request }) => {
    const startedAt = Date.now();
    const response = await request.get(OBJECTS);
    const elapsed = Date.now() - startedAt;

    expect(response.status()).toBe(200);
    expect(elapsed).toBeLessThan(2000);
  });
});
