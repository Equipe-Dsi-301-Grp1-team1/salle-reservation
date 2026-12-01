const path = require('path');

// TEC-11 : configuration de l'envoi de fichiers.
// UPLOAD_DIR permet de pointer vers un disque persistant en production
// (sinon les photos disparaissent à chaque déploiement).
const UPLOAD_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.join(__dirname, '..', '..', 'uploads');

module.exports = {
  UPLOAD_DIR,
  ROOM_PHOTOS_DIR: path.join(UPLOAD_DIR, 'rooms'),
  ROOM_PHOTOS_URL_PREFIX: '/uploads/rooms',
  MAX_PHOTOS_PER_ROOM: 5,
  MAX_PHOTO_SIZE: 2 * 1024 * 1024, // 2 Mo
  PHOTO_FIELD_NAME: 'photos'
};
