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

const createAccountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false
});

router.use(async (req, res, next) => {
  try {
    if (req.session?.user?.id) return next();
    const phone = String(req.body?.phone || req.params?.phone || '').replace(/\D/g, '');
    if (req.method !== 'POST' || req.path !== '/' || phone.length < 10 || phone.length > 15) {
      return res.status(401).json({ error: 'Enter your phone number first' });
    }
    const username = 'guest_' + require('crypto').randomUUID();
    const result = await db.query(
      `INSERT INTO users (username, password_hash)
       VALUES ($1, $2)
       ON CONFLICT (username) DO UPDATE SET username = EXCLUDED.username
       RETURNING id, username`,
      [username, require('crypto').randomBytes(32).toString('hex')]
    );
    req.session.user = result.rows[0];
    next();
  } catch (err) {
    console.error('Guest session error:', err.message);
    res.status(500).json({ error: 'Could not start a session' });
  }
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

router.post('/', createAccountLimiter, async (req, res) => {
  try {
    const phone = String(req.body.phone || '').replace(/\D/g, '');

    if (phone.length < 10 || phone.length > 15) {
      return res.status(400).json({ error: 'شماره تلفن معتبر نیست' });
    }

    const result = await db.query(
      `INSERT INTO whatsapp_accounts (user_id, phone, status)
       VALUES ($1, $2, 'pending')
       ON CONFLICT (user_id, phone) DO UPDATE SET phone = EXCLUDED.phone
       RETURNING id, phone, status`,
      [req.session.user.id, phone]
    );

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
    console.error('Pairing request error:', err?.stack || err);
    res.status(500).json({ error: err?.message || 'Pairing code failed. Check server logs.' });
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
