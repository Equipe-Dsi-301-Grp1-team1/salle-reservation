const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { ROOM_PHOTOS_DIR, ROOM_PHOTOS_URL_PREFIX } = require('../config/upload');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Le type réel est lu dans les premiers octets : le type MIME et le nom
// envoyés par le navigateur ne sont pas fiables.
function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer)) return null;
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return 'png';
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  return null;
}

// Écrit les fichiers sous un nom aléatoire (jamais le nom d'origine)
// et renvoie les URLs publiques relatives.
async function savePhotos(files) {
  await fs.mkdir(ROOM_PHOTOS_DIR, { recursive: true });
  const urls = [];
  try {
    for (const file of files) {
      const ext = detectImageType(file.buffer);
      const filename = `${crypto.randomUUID()}.${ext}`;
      await fs.writeFile(path.join(ROOM_PHOTOS_DIR, filename), file.buffer, { flag: 'wx' });
      urls.push(`${ROOM_PHOTOS_URL_PREFIX}/${filename}`);
    }
  } catch (error) {
    await removePhotos(urls);
    throw error;
  }
  return urls;
}

async function removePhotos(urls) {
  await Promise.all(
    (urls || []).map((url) =>
      fs.rm(path.join(ROOM_PHOTOS_DIR, path.basename(url)), { force: true }).catch(() => {})
    )
  );
}

module.exports = { detectImageType, savePhotos, removePhotos };
