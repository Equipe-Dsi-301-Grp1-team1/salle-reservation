const router = require('express').Router();
const viewController = require('../controllers/creneauViewController');

router.get('/rooms/:roomId/creneaux/recurrents', viewController.showRecurring);
router.post('/rooms/:roomId/creneaux/recurrents', viewController.openRecurring);
router.get('/rooms/:roomId/creneaux', viewController.showOpenDate);
router.post('/rooms/:roomId/creneaux', viewController.open);

module.exports = router;
