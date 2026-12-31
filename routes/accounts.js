const express = require('express');
const router = express.Router();
const db = require('../database/db');

router.use((req, res, next) => {
  if (!req.session?.user?.id) {
    return res.status(401).json({ error: 'ابتدا وارد حساب شوید' });
  }
  next();
});

router.get('/', async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, phone, status, created_at FROM whatsapp_accounts WHERE user_id = $1 ORDER BY id DESC',
      [req.session.user.id]
    );
    res.json({ success: true, accounts: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'خطای دیتابیس' });
  }
});

router.post('/', async (req, res) => {
  try {
    const phone = String(req.body.phone || '').replace(/\D/g, '');

    if (phone.length < 10 || phone.length > 15) {
      return res.status(400).json({ error: 'شماره تلفن معتبر نیست' });
    }

    const result = await db.query(
      `INSERT INTO whatsapp_accounts (user_id, phone, status)
       VALUES ($1, $2, 'pending')
       ON CONFLICT (user_id, phone) DO NOTHING
       RETURNING id, phone, status`,
      [req.session.user.id, phone]
    );

    if (!result.rows.length) {
      return res.status(409).json({ error: 'این شماره قبلاً اضافه شده است' });
    }

    res.status(201).json({
      success: true,
      account: result.rows[0],
      message: 'حساب ثبت شد؛ اتصال واتساپ هنوز فعال نیست.'
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'خطای سرور' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ error: 'شناسه نامعتبر است' });
    }

    const result = await db.query(
      'DELETE FROM whatsapp_accounts WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, req.session.user.id]
    );

    res.json({ success: result.rowCount > 0 });
  } catch (err) {
    res.status(500).json({ error: 'خطای سرور' });
  }
});

module.exports = router;
