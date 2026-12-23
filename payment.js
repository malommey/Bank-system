const express = require('express');
const crypto = require('crypto');
const { db } = require('../firebase');
const monnify = require('../monnify');

const router = express.Router();

router.get('/validate-account', async (req, res) => {
  try {
    const { accountNumber, bankCode } = req.query;
    if (!accountNumber || !bankCode) {
      return res.status(400).json({ error: 'accountNumber and bankCode required' });
    }
    const info = await monnify.validateAccount(accountNumber, bankCode);
    res.json({ success: true, accountName: info.accountName, accountNumber: info.accountNumber });
  } catch (err) {
    console.error('validate error:', err.response?.data || err.message);
    res.status(500).json({ error: 'Account validation failed' });
  }
});

router.post('/create-payment', async (req, res) => {
  try {
    const { businessId, amount, customerName, customerEmail } = req.body;
    if (!businessId || !amount) {
      return res.status(400).json({ error: 'businessId and amount required' });
    }

    const bizDoc = await db.collection('businesses').doc(String(businessId)).get();
    if (!bizDoc.exists) return res.status(404).json({ error: 'Business not found' });
    const biz = bizDoc.data();

    const reference = `PAY_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    // commit routing decision BEFORE customer pays
    await db.collection('pending_payments').doc(reference).set({
      businessId: String(businessId),
      amount: Math.round(amount),
      status: 'pending',
      createdAt: new Date().toISOString()
    });

    const txn = await monnify.initTransaction({
      amount,
      customerName: customerName || 'Customer',
      customerEmail: customerEmail || 'customer@example.com',
      reference
    });

    res.json({
      success: true,
      paymentReference: reference,
      monnifyTransactionReference: txn.transactionReference,
      accountNumber: process.env.MASTER_ACCOUNT_NUMBER,
      accountName: process.env.MASTER_ACCOUNT_NAME,
      bankCode: process.env.MASTER_BANK_CODE,
      amount,
      businessName: biz.name
    });
  } catch (err) {
    console.error('create-payment error:', err.response?.data || err.message);
    res.status(500).json({ error: 'Failed to create payment' });
  }
});

router.get('/businesses', async (req, res) => {
  const snap = await db.collection('businesses').orderBy('createdAt').get();
  const businesses = snap.docs.map(d => ({ id: d.id, name: d.data().name }));
  res.json({ businesses });
});

module.exports = router;
