const express = require('express');
const router = express.Router();
const roomCtrl = require('../controllers/agentRoomController');
const { agentOnly } = require('../middlewares/identify');
const uploadPhotos = require('../middlewares/uploadPhotos');

router.get('/equipments', roomCtrl.getAllowedEquipments);

router.use(agentOnly);

router.post('/rooms', roomCtrl.createRoom);
router.get('/rooms', roomCtrl.getMyRooms);
router.get('/rooms/:id', roomCtrl.getRoomById);
router.put('/rooms/:id', roomCtrl.updateRoom);
router.post('/rooms/:id/photos', uploadPhotos, roomCtrl.addPhotos);
router.delete('/rooms/:id', roomCtrl.deleteRoom);

module.exports = router;
