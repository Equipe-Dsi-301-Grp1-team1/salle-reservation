const Creneau = require('../models/Creneau');
const Room = require('../models/Room');

const DAY_START = '00:00';
const DAY_END = '23:59';

function makeError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function isDateText(text) {
  if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return false;
  }
  const date = new Date(text + 'T00:00:00.000Z');
  return !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

function toDate(text) {
  if (!isDateText(text)) {
    throw makeError(400, 'Date invalide.');
  }
  return new Date(text + 'T00:00:00.000Z');
}

function today() {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

async function checkRoom(roomId, agentId) {
  const room = await Room.findById(roomId);
  if (!room) {
    throw makeError(404, 'Salle introuvable.');
  }
  if (room.agentId.toString() !== agentId) {
    throw makeError(403, 'Cette salle ne vous appartient pas.');
  }
  return room;
}

async function openDate(agentId, roomId, dateText) {
  await checkRoom(roomId, agentId);
  const date = toDate(dateText);
  if (date < today()) {
    throw makeError(400, "Date passée : impossible de l'ouvrir.");
  }
  const alreadyOpen = await Creneau.findOne({ roomId: roomId, date: date });
  if (alreadyOpen) {
    throw makeError(409, 'Cette date est déjà ouverte.');
  }
  return Creneau.create({ roomId: roomId, date: date, timeStart: DAY_START, timeEnd: DAY_END });
}

async function listAvailableCreneaux(roomId, dateText) {
  const filter = { roomId: roomId, status: 'DISPONIBLE', date: { $gte: today() } };
  if (dateText) {
    filter.date = toDate(dateText);
  }
  return Creneau.find(filter).sort({ date: 1, timeStart: 1 });
}

async function roomsAvailableOn(dateText) {
  return Creneau.distinct('roomId', { date: toDate(dateText), status: 'DISPONIBLE' });
}

module.exports = { checkRoom, openDate, listAvailableCreneaux, roomsAvailableOn };
