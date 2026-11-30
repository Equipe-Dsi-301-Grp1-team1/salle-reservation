const router = require('express').Router();
const viewController = require('../controllers/creneauViewController');

router.get('/rooms/:roomId/creneaux/recurrents', viewController.showRecurring);
router.post('/rooms/:roomId/creneaux/recurrents', viewController.openRecurring);
router.get('/rooms/:roomId/creneaux/bloquer', viewController.showBlock);
router.post('/rooms/:roomId/creneaux/bloquer', viewController.block);
router.get('/rooms/:roomId/creneaux/debloquer', viewController.showUnblock);
router.post('/rooms/:roomId/creneaux/debloquer', viewController.unblock);
router.get('/rooms/:roomId/creneaux/retirer', viewController.showRemove);
router.post('/rooms/:roomId/creneaux/retirer', viewController.remove);
router.get('/rooms/:roomId/creneaux/calendrier', viewController.showCalendar);
router.get('/rooms/:roomId/creneaux', viewController.showOpenDate);
router.post('/rooms/:roomId/creneaux', viewController.open);

module.exports = router;
