# backend2
# Лабораторная работа №2

## Настройка среды разработки и первый HTTP-сервер

1) **Студент:** Горбунов Артём
2) **Группа:** ПИЖ-б-о-25-1
3) **Вариант:** 6
4) **Тема:** HTTP-методы: обработка GET, POST, PUT, DELETE
5) **Уровень:** Повышенный

---

## Цель работы
Освоить обработку различных HTTP-методов (GET, POST, PUT, DELETE) в Express/Flask. Научиться реализовывать CRUDоперации над коллекцией объектов, хранящейся в памяти сервера, а также возвращать корректные HTTP-коды ответов (200, 201, 404).

---

## Выполнение индивидуального задания

### Требования продвинутого уровня:

- Базовый CRUD (GET список и один, POST, PUT, DELETE).
- Валидация (400 Bad Request).
- Поиск, сортировка, пагинация.
- Частичное обновление (PATCH).
- Массовые операции (DELETE всех, POST bulk).
- Дополнительные эндпоинты (статистика, связи).
- Логирование в файл access.log.
- Глобальный обработчик ошибок 500.

## Код сервера — `app.js`

```
const express = require('express');
const app = express();
const port = 3000;

// Парсинг JSON в теле запросов
app.use(express.json());

// Логгирование каждого входящего запроса
app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    next();
});

// In-memory "база данных" студентов
let students = [
    { id: 1, name: 'Пушкин', group: 'Физика', course: 1, avg_grade: 4.8 },
    { id: 2, name: 'Достоевский', group: 'Математика', course: 4, avg_grade: 3.7 },
    { id: 3, name: 'Лермантов', group: 'Литература', course: 2, avg_grade: 4.3 }
]
let nextID = 4; // Счётчик для генерации id новых записей

// Вспомогательная функция валидации тела запроса
// isUpdate = true — режим PATCH (все поля опциональны)
// isUpdate = false — режим POST/PUT (name и group обязательны)
function validateStudentData(data, isUpdate = false) {
    if (!isUpdate || data.name !== undefined) {
        if (!data.name || typeof data.name !== 'string') return 'Поле name обязательно и должно быть строкой';
    }
    if (!isUpdate || data.group !== undefined) {
        if (!data.group || typeof data.group !== 'string') return 'Поле group обязательно и должно быть строкой';
    }
    if (data.course !== undefined && (typeof data.course !== 'number' || data.course < 1 || data.course > 5)) {
        return 'Поле course должно быть числом от 1 до 5';
    }
    if (data.avg_grade !== undefined && (typeof data.avg_grade !== 'number' || data.avg_grade < 2 || data.avg_grade > 5)) {
        return 'Поле avg_grade должно быть числом от 2 до 5';
    }
    return null; // Ошибок нет
}

// GET /students — список с поиском, сортировкой и пагинацией
app.get('/students', (req, res) => {
    let result = [...students]; // Копия, чтобы не мутировать исходный массив сортировкой

    // Поиск по name (регистронезависимый, подстрока)
    if (req.query.search) {
        const searchToLower = req.query.search.toLowerCase();
        result = result.filter(s => s.name.toLowerCase().includes(searchToLower));
    }

    // Сортировка по полю sort, направление order=asc|desc
    if (req.query.sort) {
        const field = req.query.sort;
        const order = req.query.order === 'desc' ? -1 : 1;
        result.sort((a, b) => {
            if (a[field] < b[field]) return -1 * order;
            if (a[field] > b[field]) return 1 * order;
            return 0;
        });
    }

    // Пагинация: page (с 1) и limit (по умолчанию 10)
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const startIndex = (page - 1) * limit;
    const endIndex = page * limit;
    const paginatedResult = result.slice(startIndex, endIndex);

    // Метаданные + данные страницы
    res.json({
        total: result.length,
        page: page,
        limit: limit,
        data: paginatedResult
    });
});

// GET /students/stats — агрегированная статистика
// ВАЖНО: этот маршрут должен идти ДО /students/:id, иначе Express перепутает 'stats' с ID
app.get('/students/stats', (req, res) => {
    const total = students.length;
    let averageGrade = 0;

    if (total > 0) {
        const sum = students.reduce((acc, s) => acc + s.avg_grade, 0);
        averageGrade = (sum / total).toFixed(2); // Округление до 2 знаков
    }

    res.json({
        total_students: total,
        average_grade: parseFloat(averageGrade)
    });
});

// GET /students/:id — один студент по id
app.get('/students/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const student = students.find(i => i.id === id);
    if (!student) {
        return res.status(404).json({ error: 'Элемент не найден' });
    }
    res.json(student);
});

// GET /students/:id/related — другие студенты из той же группы
app.get('/students/:id/related', (req, res) => {
    const id = parseInt(req.params.id);
    const student = students.find(s => s.id === id);
    if (!student) {
        return res.status(404).json({ error: 'Студент не найден' });
    }
    // Ищем всех из той же группы, исключая самого студента
    const relatedStudents = students.filter(s => s.group === student.group && s.id !== id);
    res.json({
        group: student.group,
        related_students: relatedStudents
    });
});

// POST /students — создание одного студента
app.post('/students', (req, res) => {
    const errorMsg = validateStudentData(req.body, false);
    if (errorMsg) {
        return res.status(400).json({ error: errorMsg });
    }
    const { name, group, course, avg_grade } = req.body;
    const newStudent = {
        id: nextID++,            // атомарное выделение id
        name: name,
        group: group,
        course: course || 1,     // дефолт, если не указано
        avg_grade: avg_grade || 0
    };
    students.push(newStudent);
    res.status(201).json(newStudent); // 201 Created
});

// POST /students/bulk — массовое создание из массива
app.post('/students/bulk', (req, res) => {
    const newStudents = req.body;

    // Должен прийти непустой массив
    if (!Array.isArray(newStudents) || newStudents.length === 0) {
        return res.status(400).json({ error: 'Ожидается непустой массив студентов' });
    }

    // Сначала валидируем все — чтобы не создать «наполовину»
    for (let i = 0; i < newStudents.length; i++) {
        const errorMsg = validateStudentData(newStudents[i], false);
        if (errorMsg) {
            return res.status(400).json({ error: `Ошибка в элементе ${i + 1}: ${errorMsg}` });
        }
    }

    // Все валидны — создаём
    const createdStudents = newStudents.map(s => {
        const student = {
            id: nextID++,
            name: s.name,
            group: s.group,
            course: s.course || 1,
            avg_grade: s.avg_grade || 0
        };
        students.push(student);
        return student;
    });

    res.status(201).json({
        message: `Успешно создано ${createdStudents.length} студентов`,
        created: createdStudents
    });
});

// PUT /students/:id — полная замена записи (все поля обязательны)
app.put('/students/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const index = students.findIndex(s => s.id === id);

    if (index === -1) {
        return res.status(404).json({ error: 'Студент не найден' });
    }

    const errorMsg = validateStudentData(req.body, false); // PUT: все поля обязательны
    if (errorMsg) {
        return res.status(400).json({ error: errorMsg });
    }

    const { name, group, course, avg_grade } = req.body;
    students[index] = { id, name, group, course, avg_grade }; // id сохраняем

    res.json(students[index]);
});

// PATCH /students/:id — частичное обновление (обязательных полей нет)
app.patch('/students/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const student = students.find(s => s.id === id);

    if (!student) {
        return res.status(404).json({ error: 'Студент не найден' });
    }

    const errorMsg = validateStudentData(req.body, true); // PATCH: поля опциональны
    if (errorMsg) {
        return res.status(400).json({ error: errorMsg });
    }

    // Обновляем только те поля, что пришли
    const { name, group, course, avg_grade } = req.body;
    if (name !== undefined) student.name = name;
    if (group !== undefined) student.group = group;
    if (course !== undefined) student.course = course;
    if (avg_grade !== undefined) student.avg_grade = avg_grade;

    res.json(student);
});

// DELETE /students — удалить всех (полная очистка)
app.delete('/students', (req, res) => {
    students = [];
    res.status(204).send(); // 204 No Content
});

// DELETE /students/:id — удалить одного по id
app.delete('/students/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const index = students.findIndex(i => i.id === id);
    if (index === -1) {
        return res.status(404).json({ error: 'Элемент не найден' });
    }
    students.splice(index, 1);
    res.status(204).send();
});

// 404 для несуществующих маршрутов (должен идти после всех роутов)
app.use((req, res) => {
    res.status(404).json({ error: 'Маршрут не найден' });
});

// Глобальный обработчик ошибок 500 — сигнатура с 4 аргументами обязательна
app.use((err, req, res, next) => {
    console.error('Внутренняя ошибка сервера:', err.stack);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

// Запуск сервера
app.listen(port, () => {
    console.log(`Сервер запущен на http://localhost:${port}`);
});
```

### Проверка работы эндпоинтов

1. Получение списка с поиском, сортировкой и пагинацией

`GET http://localhost:3000/students?search=иван&sort=avg_grade&order=desc&page=1&limit=2`

<img width="1072" height="519" alt="{42FB4E5C-3C15-4081-9856-B5EC5CA0FE23}" src="https://github.com/user-attachments/assets/bb43bd1e-0ce4-47d9-84fd-80897bce8ca0" />

2. Статистика (средний балл)

`GET http://localhost:3000/students/stats`

<img width="892" height="711" alt="{902D5B97-9187-4F26-8036-46C10EE9EA92}" src="https://github.com/user-attachments/assets/d7cc59e5-9de4-4f18-837f-e82f9a98d971" />

3. Связанные элементы (по группе)

`GET http://localhost:3000/students/1/related`

<img width="890" height="735" alt="{8513E33E-ED42-464E-851E-E20B22E22E7C}" src="https://github.com/user-attachments/assets/3e69f6b2-9d7d-41d1-beaa-b13f9bef2774" />

4. Создание (POST) с валидацией

`POST http://localhost:3000/students`

`{"name": "Новый", "group": "Русский", "course": 1, "avg_grade": 4.0}`

<img width="949" height="731" alt="{662DD6C4-D4F7-4789-B4DE-8975ADC33F7E}" src="https://github.com/user-attachments/assets/15de1b20-c75e-4df4-bf3f-3de1ab865596" />

5. Ошибка валидации (400)

`POST http://localhost:3000/students`

`Body: {"name": "Без группы"}`

<img width="1022" height="705" alt="{3466E0AD-B53B-4B0A-A11E-42C0FBEACA40}" src="https://github.com/user-attachments/assets/a1a45299-da95-41df-bf15-003e5b756e59" />

6. Частичное обновление (PATCH)

`PATCH http://localhost:3000/students/2`

`Body: {"avg_grade": 4.0}`

<img width="954" height="697" alt="{E68D069F-6B28-4C62-870A-F6DC016234DA}" src="https://github.com/user-attachments/assets/5209ba76-a542-4f79-a736-bff92adf4873" />

7. Удаление одного (204) и всех элементов

`DELETE http://localhost:3000/students/3`

`DELETE http://localhost:3000/students`

<img width="957" height="456" alt="{27E8E88C-CD88-4CC0-8F17-CEFE70EDB67F}" src="https://github.com/user-attachments/assets/c10a94b8-e72f-4239-9ff1-c438f48cefcd" />

<img width="948" height="436" alt="{17F895BA-0165-4F5B-9BFD-A2533F5B8EDF}" src="https://github.com/user-attachments/assets/d9ff0a97-ded2-4cca-b75e-5664b79c65b1" />

8. Логирование 

<img width="824" height="240" alt="{647864CA-C38B-4C4A-B3E4-63A6E7394ED7}" src="https://github.com/user-attachments/assets/374ca55a-b1bd-4bd2-bb27-4294b1282e9e" />

### Итоговая структура проекта

<img width="203" height="333" alt="{4CEFBDE7-D347-4588-A8ED-639B5AFAC30C}" src="https://github.com/user-attachments/assets/2f473c65-f538-4423-84c0-582bf14db657" />

## Контрольные вопросы (Продвинутый уровень)

1. Как реализовать частичное обновление (PATCH)?

Метод `PATCH` отличается от `PUT` тем, что позволяет обновлять только те поля, которые были переданы в теле запроса, не затрагивая остальные. В Express это реализуется через проверку каждого поля на `undefined`. Если поле передано, мы обновляем его в объекте, если нет — оставляем как было.

2. Как реализовать массовое удаление элементов?

Массовое удаление реализуется через очистку массива. В JavaScript проще всего присвоить переменной пустой массив: `students = []`. После этого возвращается код `204 No Content`, так как тело ответа не требуется.

3. Как реализовать массовое создание элементов?

Массовое создание принимает массив объектов в теле запроса. Сначала проверяется, что передан именно массив и он не пуст. Затем каждый элемент валидируется. Если все элементы корректны, они создаются в цикле и добавляются в общий массив. Возвращается код `201 Created` и список созданных объектов.

4. Как реализовать глобальный обработчик ошибок?

В Express глобальный обработчик ошибок — это middleware, которое принимает четыре аргумента: `(err, req, res, next)`. Express распознает его по наличию четырех аргументов. Он должен быть подключен после всех маршрутов и обычных middleware. Внутри него логируется ошибка и возвращается ответ с кодом `500`.

5. Как логировать запросы в файл?

Для работы с файлами в Node.js используется встроенный модуль `fs` (File System). Метод `fs.appendFile()` добавляет строку в конец файла, не перезаписывая его. Логирование реализуется через middleware, которое вызывается для каждого запроса.

6. Что такое REST API и какие принципы лежат в его основе?

REST (Representational State Transfer) — это архитектурный стиль для проектирования сетевых приложений. Основные принципы:

- Клиент-серверная архитектура — разделение ответственности.
- Отсутствие состояния (Stateless) — каждый запрос содержит всю необходимую информацию, сервер не хранит состояние клиента между запросами.
- Кэширование — ответы могут кэшироваться.
- динообразие интерфейса — использование стандартных HTTP-методов (GET, POST, PUT, DELETE) и идентификация ресурсов через URL.
- Слои — клиент может не знать, общается ли он с конечным сервером или промежуточным прокси.

## Вывод
В ходе лабораторной работы были освоены HTTP-методы и их применение для реализации CRUD-операций.
