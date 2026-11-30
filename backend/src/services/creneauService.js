const Creneau = require('../models/Creneau');
const Reservation = require('../models/Reservation');
const Room = require('../models/Room');

const DAY_START = '00:00';
const DAY_END = '23:59';

const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DAY_NAMES = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const STATE_NAMES = { DISPONIBLE: 'libre', RESERVE: 'reserve', BLOQUE: 'bloque' };
const STATE_TEXTS = { libre: 'libre', reserve: 'réservé', bloque: 'bloqué', 'non-ouvert': 'non ouvert' };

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

function dateToText(date) {
  return date.toISOString().slice(0, 10);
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

async function getCalendar(agentId, roomId, monthText, dayText) {
  const room = await checkRoom(roomId, agentId);

  // mois affiché : le mois choisi, sinon le mois du jour choisi, sinon le mois actuel
  let reference = new Date();
  if (isDateText(dayText)) {
    reference = toDate(dayText);
  }
  if (monthText && /^\d{4}-\d{2}$/.test(monthText) && isDateText(monthText + '-01')) {
    reference = toDate(monthText + '-01');
  }
  const year = reference.getUTCFullYear();
  const month = reference.getUTCMonth();

  const firstDay = new Date(Date.UTC(year, month, 1));
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const emptyBefore = (firstDay.getUTCDay() + 6) % 7; // la semaine commence le lundi
  const lastDay = new Date(Date.UTC(year, month, daysInMonth));

  const creneaux = await Creneau.find({ roomId: roomId, date: { $gte: firstDay, $lte: lastDay } });

  // une case par jour, avec des cases vides au début et à la fin
  const cells = [];
  for (let i = 0; i < emptyBefore; i++) {
    cells.push(null);
  }
  for (let number = 1; number <= daysInMonth; number++) {
    const text = dateToText(new Date(Date.UTC(year, month, number)));
    let state = 'non-ouvert';
    for (const creneau of creneaux) {
      if (dateToText(creneau.date) === text) {
        state = STATE_NAMES[creneau.status];
      }
    }
    cells.push({ number: number, date: text, state: state });
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  // on coupe en semaines de 7 jours
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }

  // jour sélectionné (facultatif)
  let selected = null;
  if (isDateText(dayText)) {
    const day = toDate(dayText);
    const creneau = await Creneau.findOne({ roomId: roomId, date: day });
    const label = DAY_NAMES[day.getUTCDay()] + ' ' + day.getUTCDate() + ' ' + MONTH_NAMES[day.getUTCMonth()];
    let state = 'non-ouvert';
    let reason = '';
    if (creneau) {
      state = STATE_NAMES[creneau.status];
      reason = creneau.blockReason;
    }
    selected = {
      date: dayText,
      label: label.charAt(0).toUpperCase() + label.slice(1),
      state: state,
      stateText: STATE_TEXTS[state],
      reason: reason,
    };
  }

  const monthLabel = MONTH_NAMES[month].charAt(0).toUpperCase() + MONTH_NAMES[month].slice(1) + ' ' + year;
  return {
    room: room,
    month: dateToText(firstDay).slice(0, 7),
    monthLabel: monthLabel,
    previousMonth: dateToText(new Date(Date.UTC(year, month - 1, 1))).slice(0, 7),
    nextMonth: dateToText(new Date(Date.UTC(year, month + 1, 1))).slice(0, 7),
    weeks: weeks,
    selected: selected,
  };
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

module.exports = { checkRoom, openDate, openRecurringDates, blockDate, listBlockedDates, unblockDate, listFreeDates, removeDate, getCalendar, listAvailableCreneaux, roomsAvailableOn };
