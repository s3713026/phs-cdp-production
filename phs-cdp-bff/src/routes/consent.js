const express = require('express');
const router  = express.Router();
const { requireRole } = require('../middleware/rbac');

const NOT_CONNECTED = {
  _dataStatus: 'not_connected',
  _module: 'Consent',
  _backend: 'CDP Postgres',
  _reason: 'Consent data requires a live CDP Postgres connection.',
};

router.get('/', requireRole('viewer'), (_req, res) => {
  res.json(NOT_CONNECTED);
});

router.get('/customers/:id', requireRole('viewer'), (req, res) => {
  res.json({
    customerId: req.params.id,
    marketing: false,
    analytics: false,
    personalization: false,
    updatedAt: null,
    _dataStatus: 'not_connected',
  });
});

module.exports = router;
