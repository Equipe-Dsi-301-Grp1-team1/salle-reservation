const Creneau = require('../models/Creneau');
const Reservation = require('../models/Reservation');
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

async function openRecurringDates(agentId, roomId, startDateText, endDateText, weekdays) {
  await checkRoom(roomId, agentId);

  const startDate = toDate(startDateText);
  const endDate = toDate(endDateText);
  if (endDate < startDate) {
    throw makeError(400, 'La date de fin doit être postérieure ou égale à la date de début.');
  }

  if (!Array.isArray(weekdays) || weekdays.length === 0) {
    throw makeError(400, 'Sélectionnez au moins un jour de la semaine.');
  }

  const selectedDays = [...new Set(weekdays.map(Number))];
  if (selectedDays.some(day => !Number.isInteger(day) || day < 0 || day > 6)) {
    throw makeError(400, 'Sélection des jours invalide.');
  }

  const dates = [];
  for (const current = new Date(startDate); current <= endDate; current.setUTCDate(current.getUTCDate() + 1)) {
    if (current < today()) {
      throw makeError(400, 'La période ne peut pas contenir de dates passées.');
    }
    if (selectedDays.includes(current.getUTCDay())) {
      dates.push(new Date(current));
    }
  }

  if (dates.length === 0) {
    throw makeError(400, 'Aucune date ne correspond aux jours sélectionnés dans cette période.');
  }

  const existing = await Creneau.find({ roomId, date: { $in: dates } }).select('date');
  if (existing.length > 0) {
    throw makeError(409, 'Au moins une date sélectionnée est déjà ouverte. Aucune date n’a été ajoutée.');
  }

  const creneaux = dates.map(date => ({
    roomId,
    date,
    timeStart: DAY_START,
    timeEnd: DAY_END,
    status: 'DISPONIBLE',
  }));

  return Creneau.insertMany(creneaux);
}

async function blockDate(agentId, roomId, dateText, reason) {
  await checkRoom(roomId, agentId);
  const date = toDate(dateText);

  const creneaux = await Creneau.find({ roomId: roomId, date: date });
  if (creneaux.length === 0) {
    throw makeError(404, "Cette date n'est pas ouverte.");
  }

  for (const creneau of creneaux) {
    if (creneau.status === 'RESERVE') {
      throw makeError(409, 'Blocage impossible : une réservation est validée ce jour-là.');
    }
  }

  await Creneau.updateMany(
    { roomId: roomId, date: date },
    { status: 'BLOQUE', blockReason: reason || '' }
  );
}

async function listBlockedDates(agentId, roomId) {
  await checkRoom(roomId, agentId);
  return Creneau.find({ roomId: roomId, status: 'BLOQUE', date: { $gte: today() } }).sort({ date: 1 });
}

async function unblockDate(agentId, roomId, dateText) {
  await checkRoom(roomId, agentId);
  const date = toDate(dateText);

  const blocked = await Creneau.find({ roomId: roomId, date: date, status: 'BLOQUE' });
  if (blocked.length === 0) {
    throw makeError(404, "Cette date n'est pas bloquée.");
  }

  await Creneau.updateMany(
    { roomId: roomId, date: date, status: 'BLOQUE' },
    { status: 'DISPONIBLE', blockReason: '' }
  );
}

async function listFreeDates(agentId, roomId) {
  await checkRoom(roomId, agentId);
  return Creneau.find({ roomId: roomId, status: 'DISPONIBLE', date: { $gte: today() } }).sort({ date: 1 });
}

async function removeDate(agentId, roomId, dateText) {
  await checkRoom(roomId, agentId);
  const date = toDate(dateText);

  const creneaux = await Creneau.find({ roomId: roomId, date: date });
  if (creneaux.length === 0) {
    throw makeError(404, "Cette date n'est pas ouverte.");
  }

  const ids = [];
  let reserved = false;
  for (const creneau of creneaux) {
    ids.push(creneau._id);
    if (creneau.status === 'RESERVE') {
      reserved = true;
    }
  }

  const request = await Reservation.findOne({
    creneaux: { $in: ids },
    status: { $in: ['EN_ATTENTE', 'VALIDEE', 'PAYEE'] },
  });
  if (reserved || request) {
    throw makeError(409, 'Retrait impossible : une demande est en attente, validée ou payée ce jour-là.');
  }

  await Creneau.deleteMany({ roomId: roomId, date: date });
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

module.exports = { checkRoom, openDate, openRecurringDates, blockDate, listBlockedDates, unblockDate, listFreeDates, removeDate, listAvailableCreneaux, roomsAvailableOn };
