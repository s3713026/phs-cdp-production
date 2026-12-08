const express = require('express');
const router  = express.Router();
const MauticAdapter      = require('../adapters/MauticAdapter');
const RudderStackAdapter = require('../adapters/RudderStackAdapter');

router.get('/', async (_req, res) => {
  const mautic      = new MauticAdapter();
  const rudderstack = new RudderStackAdapter();

  const [mauticOk, rsOk] = await Promise.all([
    mautic.healthCheck(),
    rudderstack.healthCheck(),
  ]);

  res.json({
    status:    'ok',
    service:   'phs-cdp-bff',
    version:   '1.0.0',
    timestamp: new Date().toISOString(),
    mode:      'live',
    integrations: {
      mautic: {
        url:    process.env.MAUTIC_BASE_URL,
        status: mauticOk?.status === 'connected' ? 'connected' : 'error',
      },
      rudderstack: {
        url:    process.env.RUDDERSTACK_DATA_PLANE_URL,
        status: rsOk?.status === 'connected' ? 'connected' : 'error',
      },
    },
  });
});

module.exports = router;
