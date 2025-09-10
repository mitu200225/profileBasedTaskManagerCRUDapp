
const express = require('express');
const pool = require('../db');
const bcrypt = require('bcrypt');
const { signToken } = require('../helpers/jwt');
const dotenv = require('dotenv');
dotenv.config();

const router = express.Router();
const SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS || '10');

router.post('/register', async (req, res) => {
  const { username, email, password, role } = req.body;
  if (!username || !email || !password) return res.status(400).json({ message: 'Missing fields' });

  const conn = await pool.getConnection();
  try {
    
    const [existing] = await conn.query('SELECT id FROM users WHERE username = ? OR email = ? LIMIT 1', [username, email]);
    if (existing.length) return res.status(409).json({ message: 'Username or email already taken' });

    const hash = await bcrypt.hash(password, SALT_ROUNDS);
    const [result] = await conn.query('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)', [username, email, hash, role || 'user']);
    const userId = result.insertId;
    const token = signToken({ id: userId, username, role: role || 'user' });
    res.status(201).json({ token, user: { id: userId, username, email, role: role || 'user' }});
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  } finally {
    conn.release();
  }
});

router.post('/login', async (req, res) => {
  const { emailOrUsername, password } = req.body;
  if (!emailOrUsername || !password) return res.status(400).json({ message: 'Missing fields' });

  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query('SELECT id, username, email, password_hash, role FROM users WHERE email = ? OR username = ? LIMIT 1', [emailOrUsername, emailOrUsername]);
    if (rows.length === 0) return res.status(401).json({ message: 'Invalid credentials' });

    const user = rows[0];
    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) return res.status(401).json({ message: 'Invalid credentials' });

    const token = signToken({ id: user.id, username: user.username, role: user.role });
    res.json({ token, user: { id: user.id, username: user.username, email: user.email, role: user.role }});
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  } finally {
    conn.release();
  }
});

module.exports = router;
