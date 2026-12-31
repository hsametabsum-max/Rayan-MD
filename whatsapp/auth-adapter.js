const {
  initAuthCreds,
  BufferJSON,
  proto,
  makeCacheableSignalKeyStore,
  addTransactionCapability
} = require('@whiskeysockets/baileys');

const store = require('./session-store');
const logger = require('pino')({ level: 'silent' });

function encode(value) {
  return JSON.stringify(value, BufferJSON.replacer);
}

function decode(value) {
  return JSON.parse(value, BufferJSON.reviver);
}

async function usePostgresAuth(accountId) {
  const saved = await store.load(accountId);

  const state = saved
    ? decode(encode(saved))
    : { creds: initAuthCreds(), keys: {} };

  let writeQueue = Promise.resolve();

  async function persist() {
    const snapshot = decode(encode({
      creds: state.creds,
      keys: state.keys
    }));

    const write = writeQueue.then(() => store.save(accountId, snapshot));
    writeQueue = write.catch(() => {});
    return write;
  }

  const durableKeys = {
    async get(type, ids) {
      const result = {};

      for (const id of ids) {
        const value = state.keys[type]?.[id];

        if (value !== undefined && value !== null) {
          result[id] = type === 'app-state-sync-key'
            ? proto.Message.AppStateSyncKeyData.fromObject(value)
            : value;
        }
      }

      return result;
    },

    async set(data) {
      for (const [type, entries] of Object.entries(data)) {
        state.keys[type] ||= {};

        for (const [id, value] of Object.entries(entries)) {
          if (value === null || value === undefined) {
            delete state.keys[type][id];
          } else {
            state.keys[type][id] = value;
          }
        }
      }

      await persist();
    },

    async clear() {
      state.keys = {};
      await persist();
    }
  };

  const transactionalKeys = addTransactionCapability(
    durableKeys,
    logger,
    {
      maxCommitRetries: 10,
      delayBetweenTriesMs: 300
    }
  );

  const keys = makeCacheableSignalKeyStore(
    transactionalKeys,
    logger
  );

  return {
    state: {
      creds: state.creds,
      keys
    },
    saveCreds: persist
  };
}

module.exports = { usePostgresAuth };
