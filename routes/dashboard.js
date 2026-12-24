const express = require('express');
const { db } = require('../firebase');
const router = express.Router();

router.get('/summary', async (req, res) => {
  const bizSnap = await db.collection('businesses').get();
  const txSnap = await db.collection('transactions').get();

  const balances = {};
  const counts = {};
  txSnap.forEach(doc => {
    const { businessId, amount } = doc.data();
    balances[businessId] = (balances[businessId] || 0) + amount;
    counts[businessId] = (counts[businessId] || 0) + 1;
  });

  const businesses = bizSnap.docs.map(d => ({
    id: d.id,
    name: d.data().name,
    balance: balances[d.id] || 0,
    txnCount: counts[d.id] || 0
  }));

  const masterTotal = businesses.reduce((s, b) => s + b.balance, 0);
  res.json({ businesses, masterTotal });
});

router.get('/business/:id/transactions', async (req, res) => {
  const snap = await db.collection('transactions')
    .where('businessId', '==', req.params.id)
    .orderBy('paidAt', 'desc')
    .limit(100)
    .get();
  const transactions = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  res.json({ transactions });
});

module.exports = router;
