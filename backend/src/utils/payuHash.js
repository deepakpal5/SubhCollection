const crypto = require('crypto');

function sha512(str) {
  return crypto.createHash('sha512').update(str, 'utf8').digest('hex');
}

function generatePayuRequestHash({
  key,
  txnid,
  amount,
  productinfo,
  firstname,
  email,
  salt,
  udf1 = '',
  udf2 = '',
  udf3 = '',
  udf4 = '',
  udf5 = ''
}) {
  const hashString = [
    key,
    txnid,
    amount,
    productinfo,
    firstname,
    email,
    udf1,
    udf2,
    udf3,
    udf4,
    udf5,
    '',
    '',
    '',
    '',
    '',
    salt
  ].join('|');

  return sha512(hashString);
}

function verifyPayuResponseHash(payload, salt) {
  const {
    key,
    txnid,
    amount,
    productinfo,
    firstname,
    email,
    status,
    hash,
    udf1 = '',
    udf2 = '',
    udf3 = '',
    udf4 = '',
    udf5 = '',
    additionalCharges
  } = payload;

  if (!hash || !status || !txnid || !key) return false;

  const baseChain = [
    salt,
    status,
    '',
    '',
    '',
    '',
    '',
    udf5,
    udf4,
    udf3,
    udf2,
    udf1,
    email,
    firstname,
    productinfo,
    amount,
    txnid,
    key
  ].join('|');

  const expectedHash = additionalCharges
    ? sha512(`${additionalCharges}|${baseChain}`)
    : sha512(baseChain);

  const a = Buffer.from(expectedHash, 'hex');
  const b = Buffer.from(String(hash).toLowerCase(), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

module.exports = {
  generatePayuRequestHash,
  verifyPayuResponseHash
};