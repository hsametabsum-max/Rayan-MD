const express = require('express');
const db = require('./database/db');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.set('trust proxy', 1);
if (!process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET is missing');
}
app.use(session({
  store: new PgSession({
    pool: db,
    tableName: 'user_sessions',
    createTableIfMissing: true
  }),
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: 'auto',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  }
}));


async function startServer() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      username VARCHAR(50) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS whatsapp_accounts (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      phone VARCHAR(20) NOT NULL,
      status VARCHAR(20) DEFAULT 'pending',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(user_id, phone)
    );
  `);

  console.log('Database tables ready');

  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/accounts', require('./routes/accounts'));

  app.get('/', (req, res) => {
    res.send(`
      <!DOCTYPE html>
      <html lang="fa" dir="rtl">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>RAYAN-MD</title>
        <style>
          body {background:#081510;color:white;font-family:sans-serif;text-align:center;padding:35px 15px}
          .card {max-width:380px;margin:50px auto;background:#14251c;padding:25px;border-radius:20px}
          input,button {width:100%;box-sizing:border-box;padding:15px;margin-top:15px;border-radius:10px;font-size:16px}
          input {background:#091a12;color:white;border:1px solid #35634b}
          button {background:#20c767;color:#06210f;border:0;font-weight:bold}
          footer {margin-top:70px;color:#a5b8aa;line-height:2}
        </style>
      </head>
      <body>
        <div class="card">
          <h1>🤖 RAYAN-MD</h1>
          <p>ربات واتساپ فارسی</p>
          <h3>اتصال واتساپ</h3>
          <form method="POST" action="/connect">
            <input name="phone" placeholder="شماره با کد کشور" required>
            <button>ادامه اتصال</button>
          </form>
        </div>
        <footer>
          <h3>درباره رایان</h3>
          ربات واتساپ فارسی RAYAN-MD
          <p>۰۷۷۵۵۶۱۰۳۵</p>
          <p>۰۷۸۵۳۲۰۱۱۷</p>
          <p>۰۷۰۵۹۳۰۳۷۱</p>
          © 2026 RAYAN-MD
        </footer>
      </body>
      </html>
    `);
  });

  app.post('/connect', (req, res) => {
    res.send('درخواست ثبت شد. سیستم اتصال واتساپ هنوز راه‌اندازی نشده است.');
  });

  app.get('/status', async (req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ bot: 'RAYAN-MD', status: 'online', database: 'connected' });
    } catch (err) {
      res.status(503).json({ bot: 'RAYAN-MD', status: 'database_error' });
    }
  });

  const port = process.env.PORT || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log('RAYAN-MD online on port ' + port);
  });
}

startServer().catch(err => {
  console.error('Server startup failed:', err.message);
  process.exit(1);
});
