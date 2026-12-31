const accounts = new Map();

function addAccount(userId, phoneNumber, credentials) {
  const id = `${userId}:${phoneNumber}`;

  accounts.set(id, {
    userId,
    phoneNumber,
    credentials,
    status: 'pending',
    createdAt: new Date()
  });

  return id;
}

function getAccounts(userId) {
  return [...accounts.values()]
    .filter(account => account.userId === userId)
    .map(({ credentials, ...account }) => account);
}

function removeAccount(userId, phoneNumber) {
  return accounts.delete(`${userId}:${phoneNumber}`);
}

module.exports = {
  addAccount,
  getAccounts,
  removeAccount
};
