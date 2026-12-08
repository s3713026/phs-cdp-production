const express = require('express');
const router  = express.Router();
const { requireRole } = require('../middleware/rbac');

const NOT_CONNECTED = {
  data: [],
  total: 0,
  _dataStatus: 'not_connected',
  _module: 'Campaigns',
  _backend: 'Mautic',
  _reason: 'Campaign engine requires a live Mautic connection.',
};

router.get('/', requireRole('viewer'), (_req, res) => {
  res.json(NOT_CONNECTED);
});

router.get('/:id', requireRole('viewer'), (_req, res) => {
  res.status(404).json({ error: { message: 'Campaign not found — Mautic not connected', code: 'NOT_CONNECTED' } });
});

router.post('/', requireRole('operator'), (_req, res) => {
  res.status(503).json({ error: { message: 'Campaign creation requires Mautic integration (not yet connected).', code: 'NOT_CONNECTED' } });
});

router.patch('/:id', requireRole('operator'), (_req, res) => {
  res.status(503).json({ error: { message: 'Campaign update requires Mautic integration (not yet connected).', code: 'NOT_CONNECTED' } });
});

module.exports = router;
