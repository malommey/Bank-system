const express = require('express');
const crypto = require('crypto');
const { db } = require('../firebase');

const router = express.Router();

function verifySignature(rawBody, signature, secret) {
  if (!signature || !/^[0-9a-fA-F]{128}$/.test(signature)) return false;
  const expected = crypto.createHmac('sha512', secret).update(rawBody).digest();
  return crypto.timingSafeEqual(Buffer.from(signature, 'hex'), expected);
}

router.post('/monnify', express.raw({ type: '*/*' }), async (req, res) => {
  const rawBody = req.body;
  const signature = req.get('monnify-signature');

  if (process.env.MONNIFY_ENV === 'live') {
    if (!verifySignature(rawBody, signature, process.env.MONNIFY_SECRET)) {
      console.warn('Invalid webhook signature');
      return res.sendStatus(401);
    }
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString());
  } catch {
    return res.sendStatus(400);
  }

  if (event.eventType !== 'SUCCESSFUL_TRANSACTION') {
    return res.sendStatus(200);
  }

  const { paymentReference, transactionReference, amountPaid } = event.eventData;

  try {
    const txRef = db.collection('transactions').doc(transactionReference);
    const existing = await txRef.get();
    if (existing.exists) return res.sendStatus(200); // idempotent

    const pendingDoc = await db.collection('pending_payments').doc(paymentReference).get();
    if (!pendingDoc.exists) {
      console.warn('No pending payment for ref:', paymentReference);
      return res.sendStatus(200);
    }
    const pending = pendingDoc.data();

    // atomic-ish write: ledger + mark pending paid
    await db.runTransaction(async (t) => {
      t.set(txRef, {
        businessId: pending.businessId,
        amount: Math.round(amountPaid),
        status: 'settled',
        paidAt: new Date().toISOString()
      });
      t.update(db.collection('pending_payments').doc(paymentReference), { status: 'paid' });
    });

    console.log(`✅ Routed ₦${amountPaid} → business ${pending.businessId}`);
  } catch (err) {
    console.error('Webhook processing error:', err.message);
  }

  res.sendStatus(200);
});

module.exports = router;
