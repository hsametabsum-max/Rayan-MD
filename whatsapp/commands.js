const CHANNEL = 'https://whatsapp.com/channel/0029VbEawrqCXC3EcwHNvH3f';

function getText(message) {
  const m = message.message || {};
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    ''
  ).trim();
}

async function handleMessage(sock, message) {
  if (!message.message || message.key.fromMe) return;

  const text = getText(message).toLowerCase();
  const jid = message.key.remoteJid;

  if (!text || !jid || jid === 'status@broadcast') return;

  let reply = '';

  if (['سلام', 'سلام ربات'].includes(text)) {
    reply = 'سلام 👋\nبه ربات RAYAN-MD خوش آمدید.\nبرای دیدن امکانات، «منو» را بفرستید.';
  } else if (['منو', 'menu', 'help'].includes(text)) {
    reply =
      '╭━━━〔 🤖 RAYAN-MD 〕━━━╮\n' +
      '┃ 🌟 منوی اصلی ربات\n' +
      '┣━━━━━━━━━━━━━━\n' +
      '┃ سلام      خوش‌آمدگویی\n' +
      '┃ منو       نمایش دستورات\n' +
      '┃ ساعت      ساعت فعلی\n' +
      '┃ تاریخ     تاریخ امروز\n' +
      '┃ ربات      وضعیت ربات\n' +
      '┣━━━━━━━━━━━━━━\n' +
      '┃ 📢 عضویت در کانال:\n' +
      '┃ ' + CHANNEL + '\n' +
      '╰━━━━━━━━━━━━━━╯\n' +
      'ساخته‌شده توسط RAYAN';
  } else if (text === 'ربات') {
    reply = '🤖 RAYAN-MD فعال است.';
  } else if (text === 'ساعت') {
    reply = '🕒 ' + new Date().toLocaleTimeString('fa-AF');
  } else if (text === 'تاریخ') {
    reply = '📅 ' + new Date().toLocaleDateString('fa-AF');
  }

  if (reply) {
    await sock.sendMessage(jid, { text: reply });
  }
}

module.exports = { handleMessage };
