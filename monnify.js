const axios = require('axios');
require('dotenv').config();

const BASE = process.env.MONNIFY_ENV === 'live'
  ? 'https://api.monnify.com'
  : 'https://sandbox.monnify.com';

let cachedToken = null;
let tokenExpiry = 0;

async function getToken() {
  if (cachedToken && Date.now() < tokenExpiry) return cachedToken;

  const basic = Buffer.from(
    `${process.env.MONNIFY_API_KEY}:${process.env.MONNIFY_SECRET}`
  ).toString('base64');

  const res = await axios.post(`${BASE}/api/v1/auth/login`, null, {
    headers: { Authorization: `Basic ${basic}` }
  });

  cachedToken = res.data.responseBody.accessToken;
  tokenExpiry = Date.now() + (res.data.responseBody.expiresIn * 1000) - 60000;
  return cachedToken;
}

// Validate account name (your master account)
async function validateAccount(accountNumber, bankCode) {
  const token = await getToken();
  const res = await axios.get(`${BASE}/api/v1/disbursements/account/validate`, {
    params: { accountNumber, bankCode },
    headers: { Authorization: `Bearer ${token}` }
  });
  return res.data.responseBody; // { accountNumber, accountName, bankCode }
}

// Initialize a transaction (gives you a transactionReference)
async function initTransaction({ amount, customerName, customerEmail, reference }) {
  const token = await getToken();
  const res = await axios.post(`${BASE}/api/v1/merchant/transactions/init-transaction`, {
    amount,
    customerName,
    customerEmail,
    paymentReference: reference,
    paymentDescription: 'Business payment',
    currencyCode: 'NGN',
    contractCode: process.env.MONNIFY_CONTRACT_CODE,
    redirectUrl: 'http://localhost:3000/done'
  }, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return res.data.responseBody; // { transactionReference, ... }
}

module.exports = { getToken, validateAccount, initTransaction, BASE };
