const pino = require('pino');
const { handleMessage } = require('./commands');
const { usePostgresAuth } = require('./auth-adapter');

const sockets = new Map();
const connecting = new Map();
const statuses = new Map();

async function connectAccount(accountId, phone) {
  const id = String(accountId);

  if (sockets.has(id)) {
    return {
      success: true,
      status: statuses.get(id) || 'connecting',
      phone
    };
  }

  if (connecting.has(id)) {
    return connecting.get(id);
  }

  const task = (async () => {
    let socket;
    let timeout;

    try {
      const baileys = await import('@whiskeysockets/baileys');
      const auth = await usePostgresAuth(id);

      socket = baileys.default({
        auth: auth.state,
        browser: ['RAYAN-MD', 'Chrome', '1.0.0'],
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        markOnlineOnConnect: false
      });

      sockets.set(id, socket);
      statuses.set(id, 'connecting');

      socket.ev.on('creds.update', () => {
        auth.saveCreds().catch(err => {
          console.error('Session save error:', err.message);
        });
      });

      socket.ev.on('connection.update', ({ connection, lastDisconnect }) => {
        if (connection === 'open') {
          statuses.set(id, 'connected');
          console.log('WhatsApp connected:', id);
        }

        if (connection === 'close') {
          if (sockets.get(id) === socket) {
            sockets.delete(id);
          }

          statuses.set(id, 'disconnected');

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

      await Promise.race([
        socket.waitForSocketOpen(),
        new Promise((_, reject) => {
          timeout = setTimeout(() => {
            reject(new Error('زمان بازشدن ارتباط واتساپ تمام شد'));
          }, 45000);
        })
      ]);

      if (
        sockets.get(id) !== socket ||
        statuses.get(id) === 'disconnected'
      ) {
        throw new Error('ارتباط واتساپ پیش از آماده‌شدن قطع شد');
      }

      if (statuses.get(id) !== 'connected') {
        statuses.set(id, 'ready');
      }

      return {
        success: true,
        status: statuses.get(id),
        phone
      };
    } catch (err) {
      if (socket) {
        if (sockets.get(id) === socket) {
          sockets.delete(id);
        }

        statuses.set(id, 'disconnected');

        try {
          socket.end(undefined);
        } catch {}
      }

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
  const status = statuses.get(id);

  if (!socket || !['ready', 'connected'].includes(status)) {
    throw new Error('ارتباط واتساپ هنوز آماده نیست');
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
