const axios = require('axios');
require('dotenv').config();

const BASE = process.env.MONNIFY_ENV === 'live'
  ? 'https://api.monnify.com/api'
  : 'https://sandbox.monnify.com/api';

let cachedToken = null;
let tokenExpiry = 0;

async function getToken() {
  if (cachedToken && Date.now() < tokenExpiry) return cachedToken;

  const apiKey = (process.env.MONNIFY_API_KEY || '').trim();
  const secret = (process.env.MONNIFY_SECRET || '').trim();

  if (!apiKey || !secret) {
    throw new Error('MONNIFY_API_KEY or MONNIFY_SECRET is missing on Render');
  }

  const basic = Buffer.from(`${apiKey}:${secret}`).toString('base64');

  // CORRECT endpoint is v1/auth/login (NOT v2)
  const res = await axios.post(`${BASE}/v1/auth/login`, null, {
    headers: { Authorization: `Basic ${basic}` }
  });

  const body = res.data && res.data.responseBody;
  if (!body || !body.accessToken) {
    throw new Error('Monnify login response did not include accessToken');
  }

  cachedToken = body.accessToken;
  tokenExpiry = Date.now() + (body.expiresIn * 1000) - 60000;
  return cachedToken;
}

// Validate account name (your master account) — v2 endpoint
async function validateAccount(accountNumber, bankCode) {
  const token = await getToken();
  const res = await axios.get(`${BASE}/v2/disbursements/account/validate`, {
    params: { accountNumber, bankCode },
    headers: { Authorization: `Bearer ${token}` }
  });
  return res.data.responseBody; // { accountNumber, accountName, bankCode }
}

// Initialize a transaction — v1 endpoint
async function initTransaction({ amount, customerName, customerEmail, reference }) {
  const token = await getToken();
  const res = await axios.post(`${BASE}/v1/merchant/transactions/init-transaction`, {
    amount,
    customerName,
    customerEmail,
    paymentReference: reference,
    paymentDescription: 'Business payment',
    currencyCode: 'NGN',
    contractCode: (process.env.MONNIFY_CONTRACT_CODE || '').trim(),
    redirectUrl: `${process.env.APP_URL || 'http://localhost:3000'}/done`
  }, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return res.data.responseBody;
}

module.exports = { getToken, validateAccount, initTransaction, BASE };
