const pino = require('pino');
const { handleMessage } = require('./commands');
const { usePostgresAuth } = require('./auth-adapter');

const sockets = new Map();
const connecting = new Map();
const statuses = new Map();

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

    let settled = false;
    let resolveReady;
    let rejectReady;

    const readyPromise = new Promise((resolve, reject) => {
      resolveReady = resolve;
      rejectReady = reject;
    });

    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        rejectReady(new Error('زمان اتصال واتساپ تمام شد'));
      }
    }, 45000);

    socket.ev.on('creds.update', () => {
      auth.saveCreds().catch(err =>
        console.error('Session save error:', err.message)
      );
    });

    socket.ev.on('connection.update', ({ connection, lastDisconnect }) => {
      if (connection === 'open') {
        statuses.set(id, 'connected');
        console.log('WhatsApp connected:', id);

        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          resolveReady(socket);
        }
      }

      if (connection === 'close') {
        sockets.delete(id);
        statuses.set(id, 'disconnected');

        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          rejectReady(new Error('اتصال واتساپ برقرار نشد'));
        }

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

    try {
      await readyPromise;
      return { success: true, status: 'connected', phone };
    } catch (err) {
      sockets.delete(id);
      statuses.set(id, 'disconnected');
      socket.end(undefined);
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  })();

  connecting.set(id, task);

  try {
    return await task;
  } finally {
    connecting.delete(id);
  }
}

async function requestPairingCode(accountId, phone) {
  const id = String(accountId);
  const socket = sockets.get(id);

  if (!socket || statuses.get(id) !== 'connected') {
    throw new Error('اتصال واتساپ هنوز آماده نیست');
  }

  const number = String(phone).replace(/\D/g, '');

  if (number.length < 10 || number.length > 15) {
    throw new Error('شماره تلفن معتبر نیست');
  }

  return socket.requestPairingCode(number);
}

function getStatus(accountId) {
  return {
    status: statuses.get(String(accountId)) || 'disconnected'
  };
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
