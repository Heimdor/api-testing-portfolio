# 🔌 REST API Testing Portfolio

[![Playwright](https://img.shields.io/badge/Playwright-2EAD33?logo=playwright&logoColor=white)]()
[![Postman](https://img.shields.io/badge/Postman-FF6C37?logo=postman&logoColor=white)]()
[![Newman](https://img.shields.io/badge/Newman-CI-orange)]()
[![Tests](https://img.shields.io/badge/tests-21_passed-success)]()
[![Bugs Found](https://img.shields.io/badge/bugs_found-5-red)]()

Тестирование REST API двумя инструментами: **автотесты на Playwright** и **коллекция Postman с прогоном через Newman**.

**Объект тестирования:** [api.restful-api.dev](https://api.restful-api.dev) — публичный REST API с полным CRUD и реальным сохранением данных.

---

## 🔥 Главная находка

> **Значение поля `name` длиной 256 символов роняет сервер с HTTP 500.**
> Ровно 255 символов — `200 OK`. 256 — `500 Internal Server Error`.

Классическая колонка `VARCHAR(255)` без валидации на уровне приложения: исключение СУБД не перехватывается и выходит наружу как ошибка сервера.

Дефект найден **прямым применением анализа граничных значений**. Проверить самостоятельно:

```bash
# 255 символов → 200
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://api.restful-api.dev/objects \
  -H "Content-Type: application/json" -d "{\"name\":\"$(printf 'A%.0s' {1..255})\"}"

# 256 символов → 500
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://api.restful-api.dev/objects \
  -H "Content-Type: application/json" -d "{\"name\":\"$(printf 'A%.0s' {1..256})\"}"
```

Почему это Critical, а не «неправильный код ответа» — разбор в [BUG-API-005](docs/api-bug-reports.md#bug-api-005).

---

## 🚀 Запуск

```bash
npm install

# Автотесты Playwright
npm test               # весь набор
npm run test:crud      # только позитивные CRUD-сценарии
npm run test:negative  # только негативные
npm run test:report    # HTML-отчёт

# Коллекция Postman через Newman
npm run newman
```

Тесты работают против публичного стенда — дополнительная настройка не требуется. Свой адрес задаётся переменной `API_BASE_URL`.

---

## 📊 Результаты последнего прогона

**Playwright** — 21 тест, все зелёные:

```
Running 21 tests using 8 workers
  21 passed (8.5s)
```

**Newman** — 12 запросов, 33 проверки:

| Показатель | Значение |
|---|---|
| Запросов выполнено | 12 |
| Проверок выполнено | 33 |
| Проверок провалено | 1 |
| Среднее время ответа | 408 мс |
| Длительность прогона | 5.1 с |

> Единственная провалившаяся проверка — намеренная: она фиксирует открытый [BUG-API-005](docs/api-bug-reports.md#bug-api-005) и станет зелёной после исправления дефекта.

---

## 🗂 Структура

```
api-testing-portfolio/
├── tests/
│   ├── objects-crud.spec.js       # API-001…008 — позитивные сценарии
│   ├── objects-negative.spec.js   # API-101…113 — негативные, границы, контракт
│   └── helpers/api-client.js      # обёртки и генерация тестовых данных
├── postman/
│   ├── restful-api-dev.postman_collection.json    # 12 запросов, 33 проверки
│   └── restful-api-dev.postman_environment.json
├── docs/
│   ├── api-test-cases.md          # описание всех 21 кейса
│   ├── api-bug-reports.md         # 5 найденных дефектов
│   ├── api-checklist.md           # универсальный чек-лист REST API, 47 проверок
│   └── http-status-codes.md       # шпаргалка по кодам и методам
└── .github/workflows/api-tests.yml
```

---

## 🐞 Найденные дефекты

| ID | Заголовок | Severity |
|---|---|---|
| [BUG-API-005](docs/api-bug-reports.md#bug-api-005) | `name` длиннее 255 символов вызывает HTTP 500 | **Critical** |
| [BUG-API-002](docs/api-bug-reports.md#bug-api-002) | Объект создаётся с пустым `name` | Major |
| [BUG-API-003](docs/api-bug-reports.md#bug-api-003) | Объект создаётся без поля `name`, приходит `name: null` | Major |
| [BUG-API-004](docs/api-bug-reports.md#bug-api-004) | Принимается отрицательная цена | Major |
| [BUG-API-001](docs/api-bug-reports.md#bug-api-001) | POST возвращает 200 вместо 201 Created | Minor |

**Системный вывод:** четыре дефекта из пяти — отсутствие валидации входных данных. Это не пять независимых проблем, а одна: слой валидации запроса отсутствует, единственная проверка — парсинг JSON. Точечные исправления не помогут, нужна схема валидации на входе эндпоинта.

---

## 💡 Технические решения

### Известные дефекты через `test.fail()`

Тест проверяет **корректное** поведение и помечен как ожидаемо падающий:

```js
test.fail('API-112: name длиной 256 символов не должен вызывать 500', async ({ request }) => {
  const response = await request.post(OBJECTS, { data: { name: 'A'.repeat(256) } });
  expect(response.status()).toBe(400);
});
```

Прогон остаётся зелёным, дефект задокументирован в коде. Когда баг починят, тест сообщит «expected to fail, but passed» — и его нужно будет перевести в обычный. Защита от регрессии работает в обе стороны, а закомментированных тестов в репозитории не появляется.

### Изоляция тестовых данных

Стенд публичный, поэтому каждый тест создаёт объект с уникальным именем и удаляет его в `afterEach` — включая упавшие тесты. Функция `cleanup()` подавляет собственные ошибки, чтобы сбой удаления не маскировал результат самого теста. Благодаря отсутствию общего состояния безопасен режим `fullyParallel`.

### Проверка через повторное чтение

Ответ на запись формируется сервером и не доказывает, что данные сохранены. Тесты `API-004` и `API-005` перечитывают объект отдельным `GET` и сравнивают с отправленным — так ловятся дефекты сериализации и потери точности чисел.

---

## 🔄 CI

Пайплайн [.github/workflows/api-tests.yml](.github/workflows/api-tests.yml) запускает оба набора при каждом push, pull request и по расписанию — ежедневно в 6:00 UTC.

Прогон по расписанию нужен, потому что стенд внешний: тесты могут упасть без единого изменения в коде, и об этом лучше узнать раньше пользователя.

---

## 🔗 Связанные проекты

- **[qa-test-documentation](https://github.com/Heimdor/qa-test-documentation)** — тест-планы, чек-листы, тест-кейсы, техники тест-дизайна
- **[traineeAutoTest](https://github.com/Heimdor/traineeAutoTest)** — UI-автотесты Playwright, Page Object Model + Allure
- **[sql-for-qa](https://github.com/Heimdor/sql-for-qa)** — SQL для проверки данных

---

## 👤 Автор

**Oleg** — QA Engineer
[![Telegram](https://img.shields.io/badge/Telegram-@Heimdor-26A5E4?logo=telegram&logoColor=white)](https://t.me/Heimdor)
[![GitHub](https://img.shields.io/badge/GitHub-Heimdor-181717?logo=github&logoColor=white)](https://github.com/Heimdor)
