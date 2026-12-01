// Point d'entrée des routes de la réservation.
const router = require('express').Router();

router.use('/api', require('./bookingRoutes'));

module.exports = router;
