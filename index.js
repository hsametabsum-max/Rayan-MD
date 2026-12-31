const express = require('express');
const path = require('path');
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


  await db.query(`
    CREATE TABLE IF NOT EXISTS whatsapp_sessions (
      account_id BIGINT PRIMARY KEY
        REFERENCES whatsapp_accounts(id) ON DELETE CASCADE,
      encrypted_data TEXT NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  console.log('Database tables ready');

  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/accounts', require('./routes/accounts'));

  app.use(express.static(path.join(__dirname, 'public')));

  app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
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
