/**
 * Обёртки над request-фикстурой Playwright.
 *
 * Задача — убрать из тестов повторяющийся код и оставить в них только
 * проверяемое поведение. Тест должен читаться как тест-кейс, а не как
 * набор HTTP-вызовов.
 */

export const OBJECTS = '/objects';

/** Тестовые данные для создания объекта. Уникальное имя — чтобы прогоны не мешали друг другу. */
export function buildObject(overrides = {}) {
  return {
    name: `QA Portfolio Object ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    data: {
      year: 2025,
      price: 1499.99,
      'CPU model': 'Apple M4',
      'Hard disk size': '1 TB',
    },
    ...overrides,
  };
}

export async function createObject(request, payload = buildObject()) {
  const response = await request.post(OBJECTS, { data: payload });
  const body = await response.json();
  return { response, body, payload };
}

export async function getObject(request, id) {
  const response = await request.get(`${OBJECTS}/${id}`);
  return { response, body: await response.json() };
}

export async function deleteObject(request, id) {
  return request.delete(`${OBJECTS}/${id}`);
}

/**
 * Удаление без падения теста, если объект уже удалён.
 * Используется в afterEach: очистка не должна маскировать результат самого теста.
 */
export async function cleanup(request, id) {
  if (!id) return;
  try {
    await request.delete(`${OBJECTS}/${id}`);
  } catch {
    // Стенд публичный — сбой очистки не должен ронять прогон
  }
}
