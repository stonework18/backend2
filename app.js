const express = require('express');
const app = express();
const port = 3000;

app.use(express.json());
app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    next();
});

let students = [
    { id: 1, name: 'Пушкин', group: 'Физика', course: 1, avg_grade: 4.8 },
    { id: 2, name: 'Достоевский', group: 'Математика', course: 4, avg_grade: 3.7 },
    { id: 3, name: 'Лермантов', group: 'Литература', course: 2, avg_grade: 4.3 } 
]
let nextID = 4;
// Вспомагательная функция для валидации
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
// GET: поиск, сортировка, пагинация
app.get('/students', (req, res) => {
    let result = [...students];
    if (req.query.search) { // Поиск
        const searchToLower = req.query.search.toLowerCase();
        result = result.filter(s => s.name.toLowerCase().includes(searchToLower));
    }
    if (req.query.sort) { // Сортировка
        const field = req.query.sort;
        const order = req.query.order === 'desc' ? -1 : 1;
        result.sort((a, b) => {
            if (a[field] < b[field]) return -1 * order;
            if (a[field] > b[field]) return 1 * order;
            return 0;
        });
    }
    // Пагинация
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const startIndex = (page - 1) * limit;
    const endIndex = page * limit;
    const paginatedResult = result.slice(startIndex, endIndex);
    // Ответ
    res.json({
        total: result.length,
        page: page,
        limit: limit,
        data: paginatedResult
    });
});
// GET: Статистика
app.get('/students/stats', (req, res) => {
    const total = students.length;
    let averageGrade = 0;
    
    if (total > 0) {
        const sum = students.reduce((acc, s) => acc + s.avg_grade, 0);
        averageGrade = (sum / total).toFixed(2); // Округляем до 2 знаков
    }

    res.json({
        total_students: total,
        average_grade: parseFloat(averageGrade)
    });
}); // маршрут должен быть до одного элемента, иначе 
// Express перепутает 'stats' с ID
// GET /students/:id
app.get('/students/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const student = students.find(i => i.id === id);
    if (!student) {
        return res.status(404).json({ error: 'Элемент не найден' });
    }
    res.json(student);
});
// GET: СВЯЗАННЫЕ ЭЛЕМЕНТЫ
app.get('/students/:id/related', (req, res) => {
    const id = parseInt(req.params.id);
    const student = students.find(s => s.id === id);
    if (!student) {
        return res.status(404).json({ error: 'Студент не найден' });
    }
    // Ищем других студентов из той же группы
    const relatedStudents = students.filter(s => s.group 
        === student.group && s.id !== id);
    res.json({
        group: student.group,
        related_students: relatedStudents
    });
});
// POST /students/:id
app.post('/students', (req, res) => {
    const errorMsg = validateStudentData(req.body, false);
    if (errorMsg) {
        return res.status(400).json({ error: errorMsg });
    }
    const { name, group, course, avg_grade } = req.body;
    const newStudent = {
        id: nextID++,
        name: name,
        group: group,
        course: course || 1,
        avg_grade: avg_grade || 0
    };
    students.push(newStudent);
    res.status(201).json(newStudent);
});
// POST /students
app.post('/students/bulk', (req, res) => {
    const newStudents = req.body;
    // Проверка, что передан массив
    if (!Array.isArray(newStudents) || newStudents.length === 0) {
        return res.status(400).json({ error: 'Ожидается непустой массив студентов' });
    }
    // Валидация каждого элемента
    for (let i = 0; i < newStudents.length; i++) {
        const errorMsg = validateStudentData(newStudents[i], false);
        if (errorMsg) {
            return res.status(400).json({ error: `Ошибка в элементе ${i + 1}: ${errorMsg}` });
        }
    }
    // Создание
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
// PUT /students
app.put('/students/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const index = students.findIndex(s => s.id === id);

    if (index === -1) {
        return res.status(404).json({ error: 'Студент не найден' });
    }

    const errorMsg = validateStudentData(req.body, false); // При PUT все поля обязательны
    if (errorMsg) {
        return res.status(400).json({ error: errorMsg });
    }

    const { name, group, course, avg_grade } = req.body;
    students[index] = { id, name, group, course, avg_grade };

    res.json(students[index]);
});
// PATCH students/:id
app.patch('/students/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const student = students.find(s => s.id === id);

    if (!student) {
        return res.status(404).json({ error: 'Студент не найден' });
    }

    const errorMsg = validateStudentData(req.body, true); // При PATCH поля не обязательны
    if (errorMsg) {
        return res.status(400).json({ error: errorMsg });
    }

    // Обновляем только те поля, которые пришли в запросе
    const { name, group, course, avg_grade } = req.body;
    if (name !== undefined) student.name = name;
    if (group !== undefined) student.group = group;
    if (course !== undefined) student.course = course;
    if (avg_grade !== undefined) student.avg_grade = avg_grade;

    res.json(student);
});
// DELETE /students
app.delete('/students', (req, res) => {
    students = []; // Очищаем массив
    res.status(204).send(); // 204 No Content
});
// DELETE /students/:id
app.delete('/students/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const index = students.findIndex(i => i.id === id);
    if (index === -1) {
        return res.status(404).json({ error: 'Элемент не найден' });
    }
    students.splice(index, 1);
    res.status(204).send();
});

// Обработка 404
app.use((req, res) => {
    res.status(404).json({ error: 'Маршрут не найден' });
});
// ГЛОБАЛЬНЫЙ ОБРАБОТЧИК ОШИБОК 500
// В Express обработчик ошибок отличается наличием 4 аргументов
app.use((err, req, res, next) => {
    console.error('Внутренняя ошибка сервера:', err.stack);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});
// Запуск сервера
app.listen(port, () => {
    console.log(`Сервер запущен на http://localhost:${port}`);
});