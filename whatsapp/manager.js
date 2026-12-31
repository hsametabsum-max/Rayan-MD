const pino = require('pino');
const { handleMessage } = require('./commands');
const { usePostgresAuth } = require('./auth-adapter');

const sockets = new Map();
const connecting = new Map();
const statuses = new Map();
const ready = new Map();

async function connectAccount(accountId, phone) {
  const id = String(accountId);

  if (sockets.has(id)) {
    return { success: true, status: statuses.get(id), phone };
  }

  if (connecting.has(id)) return connecting.get(id);

  const task = (async () => {
    const baileys = await import('@whiskeysockets/baileys');
    const auth = await usePostgresAuth(id);

    const socket = baileys.default({
      auth: auth.state,
      browser: ['RAYAN-MD', 'Chrome', '1.0.0'],
      logger: pino({ level: 'silent' }),
      printQRInTerminal: false,
      markOnlineOnConnect: false
    });

    sockets.set(id, socket);
    statuses.set(id, 'connecting');

    let resolveReady;
    let rejectReady;

    const readyPromise = new Promise((resolve, reject) => {
      resolveReady = resolve;
      rejectReady = reject;
    });

    ready.set(id, readyPromise);

    const timeout = setTimeout(() => {
      rejectReady(new Error('زمان آماده‌سازی اتصال تمام شد'));
    }, 20000);

    socket.ev.on('creds.update', () => {
      auth.saveCreds().catch(err =>
        console.error('Session save error:', err.message)
      );
    });

    socket.ev.on('connection.update', ({ connection, qr, lastDisconnect }) => {
      if (connection === 'connecting' || qr) {
        clearTimeout(timeout);
        resolveReady(socket);
      }

      if (connection === 'open') {
        statuses.set(id, 'connected');
        clearTimeout(timeout);
        resolveReady(socket);
        console.log('WhatsApp connected:', id);
      }

      if (connection === 'close') {
        clearTimeout(timeout);
        sockets.delete(id);
        statuses.set(id, 'disconnected');
        rejectReady(new Error('اتصال واتساپ قطع شد'));

        const code = lastDisconnect?.error?.output?.statusCode;
        console.log('WhatsApp disconnected:', id, code);
      }
    });

    socket.ev.on('messages.upsert', async ({ messages }) => {
      for (const message of messages) {
        if (!message.message || message.key.fromMe) continue;

        try {
          await handleMessage(socket, message);
        } catch (err) {
          console.error('Message error:', err.message);
        }
      }
    });

    await readyPromise;
    return { success: true, status: statuses.get(id), phone };
  })();

  connecting.set(id, task);

  try {
    return await task;
  } catch (err) {
    sockets.delete(id);
    statuses.set(id, 'disconnected');
    throw err;
  } finally {
    connecting.delete(id);
    ready.delete(id);
  }
}

async function requestPairingCode(accountId, phone) {
  const id = String(accountId);
  const socket = sockets.get(id);

  if (!socket) throw new Error('اتصال واتساپ آماده نیست');

  const number = String(phone).replace(/\D/g, '');

  if (number.length < 10 || number.length > 15) {
    throw new Error('شماره تلفن معتبر نیست');
  }

  return socket.requestPairingCode(number);
}

function getStatus(accountId) {
  return { status: statuses.get(String(accountId)) || 'disconnected' };
}

async function disconnectAccount(accountId) {
  const id = String(accountId);
  const socket = sockets.get(id);

  if (socket) {
    sockets.delete(id);
    socket.end(undefined);
  }

  statuses.set(id, 'disconnected');
  return { success: true };
}

module.exports = {
  connectAccount,
  requestPairingCode,
  getStatus,
  disconnectAccount
};
