const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const db = require('../database/db');

const router = express.Router();

const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false
});

router.post('/register', loginLimit, async (req, res) => {
  try {
    const username = String(req.body.username || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!/^[a-z0-9_-]{3,30}$/.test(username))
      return res.status(400).json({ error: 'نام کاربری باید ۳ تا ۳۰ حرف انگلیسی یا عدد باشد' });

    if (Buffer.byteLength(password, 'utf8') < 8 ||
        Buffer.byteLength(password, 'utf8') > 72)
      return res.status(400).json({ error: 'رمز عبور باید حداقل ۸ بایت باشد' });

    const hash = await bcrypt.hash(password, 12);

    const result = await db.query(
      'INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username',
      [username, hash]
    );

    req.session.user = result.rows[0];

    res.status(201).json({
      success: true,
      message: 'ثبت‌نام موفق بود',
      user: req.session.user
    });
  } catch (err) {
    if (err.code === '23505')
      return res.status(409).json({ error: 'این نام کاربری قبلاً ثبت شده است' });

    console.error(err.message);
    res.status(500).json({ error: 'خطای سرور' });
  }
});

router.post('/login', loginLimit, async (req, res) => {
  try {
    const username = String(req.body.username || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    const result = await db.query(
      'SELECT id, username, password_hash FROM users WHERE username = $1',
      [username]
    );

    if (!result.rows.length ||
        !(await bcrypt.compare(password, result.rows[0].password_hash))) {
      return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است' });
    }

    const user = {
      id: result.rows[0].id,
      username: result.rows[0].username
    };

    await new Promise((resolve, reject) => {
      req.session.regenerate(err => err ? reject(err) : resolve());
    });

    req.session.user = user;

    await new Promise((resolve, reject) => {
      req.session.save(err => err ? reject(err) : resolve());
    });

    res.json({ success: true, message: 'ورود موفق بود', user });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'خطای سرور' });
  }
});

router.get('/me', (req, res) => {
  if (!req.session.user)
    return res.status(401).json({ authenticated: false });

  res.json({ authenticated: true, user: req.session.user });
});

router.post('/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) return res.status(500).json({ error: 'خروج انجام نشد' });

    res.clearCookie('connect.sid');
    res.json({ success: true, message: 'خروج موفق بود' });
  });
});

module.exports = router;
