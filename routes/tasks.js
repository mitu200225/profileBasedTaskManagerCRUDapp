
const express = require('express');
const pool = require('../db');
const auth = require('../middleware/auth');
const { permit } = require('../middleware/roles');

const router = express.Router();

router.post('/', auth, async (req, res) => {
  const { title, description, status, due_date } = req.body;
  const userId = req.user.id;

  if (!title) return res.status(400).json({ message: 'Title is required' });

  const conn = await pool.getConnection();
  try {
    const [result] = await conn.query(
      'INSERT INTO tasks (user_id, title, description, status, due_date) VALUES (?, ?, ?, ?, ?)',
      [userId, title, description || null, status || 'todo', due_date || null]
    );
    const insertedId = result.insertId;
    const [rows] = await conn.query('SELECT * FROM tasks WHERE id = ?', [insertedId]);
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  } finally {
    conn.release();
  }
});

router.get('/', auth, async (req, res) => {
  const userId = req.user.id;
  const { status, q } = req.query;
  const conn = await pool.getConnection();
  try {
    let sql = 'SELECT * FROM tasks WHERE user_id = ?';
    const params = [userId];
    if (status) {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (q) {
      sql += ' AND (title LIKE ? OR description LIKE ?)';
      params.push(`%${q}%`, `%${q}%`);
    }
    const [rows] = await conn.query(sql, params);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  } finally {
    conn.release();
  }
});

router.get('/:id', auth, async (req, res) => {
  const userId = req.user.id;
  const taskId = +req.params.id;
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query('SELECT * FROM tasks WHERE id = ? LIMIT 1', [taskId]);
    if (!rows.length) return res.status(404).json({ message: 'Task not found' });
    const task = rows[0];
    if (task.user_id !== userId && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden' });
    }
    res.json(task);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  } finally {
    conn.release();
  }
});


router.put('/:id', auth, async (req, res) => {
  const userId = req.user.id;
  const taskId = +req.params.id;
  const { title, description, status, due_date } = req.body;
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query('SELECT * FROM tasks WHERE id = ? LIMIT 1', [taskId]);
    if (!rows.length) return res.status(404).json({ message: 'Task not found' });
    const task = rows[0];
    if (task.user_id !== userId && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden' });
    }

    const updateFields = [];
    const params = [];
    if (title !== undefined) { updateFields.push('title = ?'); params.push(title); }
    if (description !== undefined) { updateFields.push('description = ?'); params.push(description); }
    if (status !== undefined) { updateFields.push('status = ?'); params.push(status); }
    if (due_date !== undefined) { updateFields.push('due_date = ?'); params.push(due_date); }
    if (updateFields.length === 0) return res.status(400).json({ message: 'No fields to update' });

    params.push(taskId);
    const sql = `UPDATE tasks SET ${updateFields.join(', ')} WHERE id = ?`;
    await conn.query(sql, params);
    const [updated] = await conn.query('SELECT * FROM tasks WHERE id = ?', [taskId]);
    res.json(updated[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  } finally {
    conn.release();
  }
});

router.delete('/:id', auth, async (req, res) => {
  const userId = req.user.id;
  const taskId = +req.params.id;
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query('SELECT * FROM tasks WHERE id = ? LIMIT 1', [taskId]);
    if (!rows.length) return res.status(404).json({ message: 'Task not found' });
    const task = rows[0];
    if (task.user_id !== userId && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden' });
    }
    await conn.query('DELETE FROM tasks WHERE id = ?', [taskId]);
    res.json({ message: 'Task deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  } finally {
    conn.release();
  }
});

router.get('/admin/all', auth, permit('admin'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query(`SELECT t.*, u.username, u.email FROM tasks t JOIN users u ON t.user_id = u.id ORDER BY t.created_at DESC`);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  } finally {
    conn.release();
  }
});

module.exports = router;
