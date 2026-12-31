const crypto = require('crypto');
const db = require('../database/db');

const keyHex = process.env.WHATSAPP_ENCRYPTION_KEY || '';

if (!/^[a-f0-9]{64}$/i.test(keyHex)) {
  throw new Error('WHATSAPP_ENCRYPTION_KEY must be 64 hex characters');
}

const KEY = Buffer.from(keyHex, 'hex');

function encrypt(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const data = Buffer.concat([
    cipher.update(JSON.stringify(value), 'utf8'),
    cipher.final()
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

function decrypt(value) {
  const raw = Buffer.from(value, 'base64');
  if (raw.length < 29) throw new Error('Invalid encrypted session');

  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const data = raw.subarray(28);

  const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
  decipher.setAuthTag(tag);

  return JSON.parse(Buffer.concat([
    decipher.update(data),
    decipher.final()
  ]).toString('utf8'));
}

async function save(accountId, value) {
  const encrypted = encrypt(value);

  await db.query(`
    INSERT INTO whatsapp_sessions (account_id, encrypted_data, updated_at)
    VALUES ($1, $2, NOW())
    ON CONFLICT (account_id)
    DO UPDATE SET encrypted_data = EXCLUDED.encrypted_data,
                  updated_at = NOW()
  `, [accountId, encrypted]);
}

async function load(accountId) {
  const result = await db.query(
    'SELECT encrypted_data FROM whatsapp_sessions WHERE account_id = $1',
    [accountId]
  );

  return result.rows.length
    ? decrypt(result.rows[0].encrypted_data)
    : null;
}

async function remove(accountId) {
  await db.query(
    'DELETE FROM whatsapp_sessions WHERE account_id = $1',
    [accountId]
  );
}

module.exports = { encrypt, decrypt, save, load, remove };
