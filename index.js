const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.send(`
    <html lang="fa" dir="rtl">
      <meta charset="UTF-8">
      <title>RAYAN-MD</title>
      <body style="background:#101b18;color:white;text-align:center;padding:60px;font-family:sans-serif">
        <h1>🤖 RAYAN-MD</h1>
        <h2>ربات واتساپ فارسی</h2>
        <p>سرور با موفقیت فعال شد.</p>
      </body>
    </html>
  `);
});

app.get('/status', (req, res) => {
  res.json({
    bot: 'RAYAN-MD',
    status: 'online'
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`RAYAN-MD running on port ${PORT}`);
});
