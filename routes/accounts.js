const express = require('express');
const router = express.Router();
const manager = require('../whatsapp/manager');

router.use(express.json());

// فهرست حساب‌های کاربر
router.get('/', (req, res) => {
  const userId = req.get('x-user-id');

  if (!userId) {
    return res.status(401).json({ error: 'شناسه کاربر ضروری است' });
  }

  res.json({
    success: true,
    accounts: manager.getAccounts(userId)
  });
});

// ثبت درخواست اتصال
router.post('/', (req, res) => {
  const userId = req.get('x-user-id');
  const phone = String(req.body.phone || '').replace(/\D/g, '');

  if (!userId) {
    return res.status(401).json({ error: 'کاربر شناسایی نشد' });
  }

  if (phone.length < 10 || phone.length > 15) {
    return res.status(400).json({ error: 'شماره معتبر نیست' });
  }

  const id = manager.addAccount(userId, phone, null);

  res.json({
    success: true,
    id,
    status: 'pending',
    message: 'درخواست ثبت شد؛ اتصال واقعی هنوز راه‌اندازی نشده است.'
  });
});

// قطع اتصال ثبت‌شده
router.delete('/:phone', (req, res) => {
  const userId = req.get('x-user-id');

  if (!userId) {
    return res.status(401).json({ error: 'شناسه کاربر ضروری است' });
  }

  const removed = manager.removeAccount(
    userId,
    req.params.phone
  );

  res.json({ success: removed });
});

module.exports = router;
