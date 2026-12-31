const express = require('express');
const app = express();
app.use('/api/accounts', require('./routes/accounts'));

app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.send(`
  <!DOCTYPE html>
  <html lang="fa" dir="rtl">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>RAYAN-MD</title>
    <style>
      body {
        background:#081510;color:white;
        font-family:sans-serif;text-align:center;
        padding:35px 15px;
      }
      .card {
        max-width:380px;margin:50px auto;
        background:#14251c;padding:25px;
        border-radius:20px;
      }
      input,button {
        width:100%;box-sizing:border-box;
        padding:15px;margin-top:15px;
        border-radius:10px;font-size:16px;
      }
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

app.get('/status', (req, res) => {
  res.json({ bot:'RAYAN-MD', status:'online' });
});

app.listen(process.env.PORT || 3000, '0.0.0.0', () => {
  console.log('RAYAN-MD online');
});
