const express = require('express');
const { rateLimit } = require('express-rate-limit');
const router = express.Router();
const db = require('../database/db');
const manager = require('../whatsapp/manager');

const pairingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false
});

router.use((req, res, next) => {
  if (!req.session?.user?.id) {
    return res.status(401).json({ error: 'ابتدا وارد حساب شوید' });
  }
  next();
});

router.get('/', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, phone, status, created_at
       FROM whatsapp_accounts
       WHERE user_id = $1 ORDER BY id DESC`,
      [req.session.user.id]
    );

    res.json({
      success: true,
      accounts: result.rows.map(account => ({
        ...account,
        connection: manager.getStatus(account.id)
      }))
    });
  } catch (err) {
    console.error(err.message);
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
      message: 'حساب ثبت شد.'
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'خطای سرور' });
  }
});


router.post('/:id/connect', async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ error: 'شناسه نامعتبر است' });
    }

    const result = await db.query(
      'SELECT id, phone FROM whatsapp_accounts WHERE id = $1 AND user_id = $2',
      [id, req.session.user.id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'حساب پیدا نشد' });
    }

    const account = result.rows[0];
    const connection = await manager.connectAccount(id, account.phone);

    res.json({ success: true, connection });
  } catch (err) {
    console.error('Account connect error:', err.message);
    res.status(500).json({ error: 'اتصال شروع نشد' });
  }
});


router.post('/:id/pairing-code', pairingLimiter, async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ error: 'شناسه نامعتبر است' });
    }

    const result = await db.query(
      'SELECT id, phone FROM whatsapp_accounts WHERE id = $1 AND user_id = $2',
      [id, req.session.user.id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'حساب پیدا نشد' });
    }

    const account = result.rows[0];

    await manager.connectAccount(id, account.phone);
    const code = await manager.requestPairingCode(id, account.phone);

    res.json({ success: true, code });
  } catch (err) {
    console.error('Pairing request error:', err.message);
    res.status(500).json({ error: 'کد جفت‌سازی ساخته نشد؛ دوباره تلاش کنید' });
  }
});

router.post('/:id/disconnect', async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ error: 'شناسه نامعتبر است' });
    }

    const result = await db.query(
      'SELECT id FROM whatsapp_accounts WHERE id = $1 AND user_id = $2',
      [id, req.session.user.id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'حساب پیدا نشد' });
    }

    await manager.disconnectAccount(id);

    res.json({ success: true, status: 'disconnected' });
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
      'SELECT id FROM whatsapp_accounts WHERE id = $1 AND user_id = $2',
      [id, req.session.user.id]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'حساب پیدا نشد' });
    }

    await manager.disconnectAccount(id);

    await db.query(
      'DELETE FROM whatsapp_accounts WHERE id = $1 AND user_id = $2',
      [id, req.session.user.id]
    );

    res.json({ success: true });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'خطای سرور' });
  }
});

module.exports = router;
