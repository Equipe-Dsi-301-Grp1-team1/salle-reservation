const multer = require('multer');
const { MAX_PHOTOS_PER_ROOM, MAX_PHOTO_SIZE, PHOTO_FIELD_NAME } = require('../config/upload');
const { detectImageType } = require('../services/photoStorage');

const FORMAT_MESSAGE = 'Format refusé : seules les images JPG et PNG sont acceptées.';
const ALLOWED_MIME = ['image/jpeg', 'image/png'];

const upload = multer({
  storage: multer.memoryStorage(), // rien n'est écrit sur le disque avant les contrôles
  limits: { fileSize: MAX_PHOTO_SIZE, files: MAX_PHOTOS_PER_ROOM },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      const error = new Error(FORMAT_MESSAGE);
      error.status = 400;
      return cb(error);
    }
    cb(null, true);
  }
}).array(PHOTO_FIELD_NAME, MAX_PHOTOS_PER_ROOM);

function multerErrorResponse(error) {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return { status: 413, message: 'Une photo dépasse la taille maximale de 2 Mo.' };
    }
    if (error.code === 'LIMIT_FILE_COUNT' || (error.code === 'LIMIT_UNEXPECTED_FILE' && error.field === PHOTO_FIELD_NAME)) {
      return { status: 400, message: `Vous pouvez envoyer ${MAX_PHOTOS_PER_ROOM} photos au maximum.` };
    }
    return { status: 400, message: `Envoi invalide : utilisez le champ « ${PHOTO_FIELD_NAME} ».` };
  }
  if (error && error.status) {
    return { status: error.status, message: error.message };
  }
  return { status: 400, message: "Envoi invalide : la requête n'a pas pu être lue." };
}

function uploadPhotos(req, res, next) {
  upload(req, res, (error) => {
    if (error) {
      const { status, message } = multerErrorResponse(error);
      return res.status(status).json({ message });
    }

    const files = req.files || [];
    if (files.length === 0) {
      return res.status(400).json({ message: 'Aucune photo envoyée.' });
    }
    if (files.some((file) => !detectImageType(file.buffer))) {
      return res.status(400).json({ message: FORMAT_MESSAGE });
    }

    req.photoFiles = files;
    next();
  });
}

module.exports = uploadPhotos;
