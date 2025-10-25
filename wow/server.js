const express = require('express');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const cors = require('cors');
const session = require('express-session');

const app = express();
app.use(express.json());
app.use(cors({ origin: true, credentials: true }));

const db = mysql.createPool({
  host: 'localhost',
  user: 'root',
  password: 'YOUR_PASSWORD',
  database: 'taskmaster'
});

app.use(session({
  secret: 'taskmaster_secret',
  resave: false,
  saveUninitialized: false,
}));

// Register
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ message: 'Missing fields' });
  const [users] = await db.query('SELECT id FROM users WHERE username=?', [username]);
  if (users.length) return res.status(400).json({ message: 'User already exists' });
  const hash = await bcrypt.hash(password, 10);
  await db.query('INSERT INTO users (username, password) VALUES (?, ?)', [username, hash]);
  res.json({ ok: true });
});

// Login
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const [users] = await db.query('SELECT * FROM users WHERE username=?', [username]);
  if (!users.length) return res.status(400).json({ message: 'User not found' });
  const user = users[0];
  if (!(await bcrypt.compare(password, user.password))) {
    return res.status(400).json({ message: 'Invalid password' });
  }
  req.session.userId = user.id;
  res.json({ ok: true, username: user.username, userId: user.id });
});

// Logout
app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

// Auth middleware
function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ message: 'Not logged in' });
  next();
}

// Get subjects and tasks
app.get('/api/subjects', requireAuth, async (req, res) => {
  const [subjects] = await db.query('SELECT * FROM subjects WHERE user_id=? ORDER BY position', [req.session.userId]);
  for (const subject of subjects) {
    const [tasks] = await db.query('SELECT * FROM tasks WHERE subject_id=? ORDER BY position', [subject.id]);
    subject.tasks = tasks;
  }
  res.json(subjects);
});

// Add subject
app.post('/api/subjects', requireAuth, async (req, res) => {
  const { title } = req.body;
  const [result] = await db.query('INSERT INTO subjects (user_id, title) VALUES (?, ?)', [req.session.userId, title || 'New Subject']);
  res.json({ id: result.insertId, title, tasks: [] });
});

// Update subject title
app.put('/api/subjects/:id', requireAuth, async (req, res) => {
  const { title } = req.body;
  await db.query('UPDATE subjects SET title=? WHERE id=? AND user_id=?', [title, req.params.id, req.session.userId]);
  res.json({ ok: true });
});

// Delete subject (and cascade tasks)
app.delete('/api/subjects/:id', requireAuth, async (req, res) => {
  await db.query('DELETE FROM subjects WHERE id=? AND user_id=?', [req.params.id, req.session.userId]);
  res.json({ ok: true });
});

// Add task
app.post('/api/tasks', requireAuth, async (req, res) => {
  const { subject_id, content } = req.body;
  const [result] = await db.query('INSERT INTO tasks (subject_id, content) VALUES (?, ?)', [subject_id, content || 'New Task']);
  res.json({ id: result.insertId, content, completed: false });
});

// Update task
app.put('/api/tasks/:id', requireAuth, async (req, res) => {
  const { content, completed } = req.body;
  await db.query('UPDATE tasks SET content=?, completed=? WHERE id=?', [content, completed, req.params.id]);
  res.json({ ok: true });
});

// Delete task
app.delete('/api/tasks/:id', requireAuth, async (req, res) => {
  await db.query('DELETE FROM tasks WHERE id=?', [req.params.id]);
  res.json({ ok: true });
});

app.listen(3001, () => {
  console.log('Server running on http://localhost:3001');
});