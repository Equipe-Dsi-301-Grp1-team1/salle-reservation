const mongoose = require('mongoose');
const os = require('node:os');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const Room = require('../src/models/Room');
const Creneau = require('../src/models/Creneau');
const Reservation = require('../src/models/Reservation');

jest.setTimeout(60000);

let mongod;
let agentId;
let room;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), { runtimeAdapters: { os } });
  await Creneau.init();
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  agentId = new mongoose.Types.ObjectId().toString();
  room = await Room.create({
    agentId,
    name: 'Salle Carthage',
    description: 'Salle de réunion à Tunis',
    address: 'Tunis',
    capacity: 50,
    pricePerHour: 100,
    isPublished: true,
  });
});

afterEach(async () => {
  await Creneau.deleteMany({});
  await Room.deleteMany({});
});

function url() {
  return '/agent/rooms/' + room._id + '/creneaux';
}

function get() {
  return request(app).get(url()).set('x-test-agent-id', agentId).query({ agentId });
}

function post(data) {
  return request(app).post(url()).set('x-test-agent-id', agentId).type('form').send({ agentId, ...data });
}

test('page without agentId is refused', async () => {
  const res = await request(app).get(url());
  expect(res.statusCode).toBe(401);
});

test('another agent cannot open a date for this room', async () => {
  const other = new mongoose.Types.ObjectId().toString();
  const res = await request(app).post(url()).set('x-test-agent-id', other).type('form').send({ agentId: other, date: '2030-01-07' });
  expect(decodeURIComponent(res.headers.location)).toContain('Cette salle ne vous appartient pas.');
  expect(await Creneau.countDocuments({ roomId: room._id })).toBe(0);
});

test('US-14 page displays the form to open one specific date', async () => {
  const res = await get();
  expect(res.statusCode).toBe(200);
  expect(res.text).toContain('Ouvrir une date');
  expect(res.text).toContain('Date à ouvrir');
  expect(res.text).toContain('Ouvrir cette date');
});

test('US-14 opens the selected date for the whole day', async () => {
  const res = await post({ date: '2030-01-07' });
  expect(res.statusCode).toBe(302);
  expect(res.headers.location).toContain('message=Date%20ouverte.');
  const creneau = await Creneau.findOne({ roomId: room._id });
  expect(creneau.status).toBe('DISPONIBLE');
  expect(creneau.timeStart).toBe('00:00');
  expect(creneau.timeEnd).toBe('23:59');
});

test('US-14 refuses a date in the past', async () => {
  const res = await post({ date: '2020-01-07' });
  expect(res.statusCode).toBe(302);
  expect(decodeURIComponent(res.headers.location)).toContain("Date passée : impossible de l'ouvrir.");
  expect(await Creneau.countDocuments({ roomId: room._id })).toBe(0);
});

test('US-14 refuses to open the same date twice', async () => {
  await post({ date: '2030-01-07' });
  const res = await post({ date: '2030-01-07' });
  expect(decodeURIComponent(res.headers.location)).toContain('Cette date est déjà ouverte.');
  expect(await Creneau.countDocuments({ roomId: room._id })).toBe(1);
});


test('US-15 open date page links to the recurring days page', async () => {
  const res = await get();
  expect(res.statusCode).toBe(200);
  expect(res.text).toContain('/creneaux/recurrents?agentId=' + agentId);
});

test('US-15 page displays recurring weekday controls', async () => {
  const res = await request(app).get(url() + '/recurrents').set('x-test-agent-id', agentId).query({ agentId });
  expect(res.statusCode).toBe(200);
  expect(res.text).toContain('Ouvrir des jours récurrents');
  expect(res.text).toContain('Date de début');
  expect(res.text).toContain('Date de fin');
  expect(res.text).toContain('Lundi');
});

test('US-15 opens all selected recurring weekdays in the period', async () => {
  const res = await request(app)
    .post(url() + '/recurrents')
    .set('x-test-agent-id', agentId)
    .type('form')
    .send({ agentId, startDate: '2030-01-07', endDate: '2030-01-18', weekdays: ['1', '5'] });

  expect(res.statusCode).toBe(302);
  expect(decodeURIComponent(res.headers.location)).toContain('4 date(s) ouverte(s).');
  const creneaux = await Creneau.find({ roomId: room._id }).sort({ date: 1 });
  expect(creneaux).toHaveLength(4);
  expect(creneaux.map(item => item.date.toISOString().slice(0, 10))).toEqual([
    '2030-01-07', '2030-01-11', '2030-01-14', '2030-01-18',
  ]);
  expect(creneaux.every(item => item.timeStart === '00:00' && item.timeEnd === '23:59' && item.status === 'DISPONIBLE')).toBe(true);
});

test('US-15 refuses a period containing past dates', async () => {
  const res = await request(app)
    .post(url() + '/recurrents')
    .set('x-test-agent-id', agentId)
    .type('form')
    .send({ agentId, startDate: '2020-01-01', endDate: '2030-01-31', weekdays: ['1'] });

  expect(decodeURIComponent(res.headers.location)).toContain('La période ne peut pas contenir de dates passées.');
  expect(await Creneau.countDocuments({ roomId: room._id })).toBe(0);
});

test('US-15 refuses the operation if one matching date is already open', async () => {
  await Creneau.create({ roomId: room._id, date: new Date('2030-01-07T00:00:00.000Z'), timeStart: '00:00', timeEnd: '23:59' });
  const res = await request(app)
    .post(url() + '/recurrents')
    .set('x-test-agent-id', agentId)
    .type('form')
    .send({ agentId, startDate: '2030-01-07', endDate: '2030-01-11', weekdays: ['1', '5'] });

  expect(decodeURIComponent(res.headers.location)).toContain('Au moins une date sélectionnée est déjà ouverte.');
  expect(await Creneau.countDocuments({ roomId: room._id })).toBe(1);
});


function blockUrl() {
  return url() + '/bloquer';
}

function postBlock(data, agent) {
  const id = agent || agentId;
  return request(app).post(blockUrl()).set('x-test-agent-id', id).type('form').send({ agentId: id, ...data });
}

test('US-16 open date page links to the block page', async () => {
  const res = await get();
  expect(res.statusCode).toBe(200);
  expect(res.text).toContain('/creneaux/bloquer?agentId=' + agentId);
});

test('US-16 page displays the block form', async () => {
  const res = await request(app).get(blockUrl()).set('x-test-agent-id', agentId).query({ agentId });
  expect(res.statusCode).toBe(200);
  expect(res.text).toContain('Bloquer une date');
  expect(res.text).toContain('Date à bloquer');
  expect(res.text).toContain('Raison');
});

test('US-16 blocks an open date with a reason', async () => {
  await Creneau.create({ roomId: room._id, date: new Date('2030-01-07T00:00:00.000Z'), timeStart: '00:00', timeEnd: '23:59' });

  const res = await postBlock({ date: '2030-01-07', reason: 'maintenance' });

  expect(res.statusCode).toBe(302);
  expect(decodeURIComponent(res.headers.location)).toContain('Date bloquée.');
  const creneau = await Creneau.findOne({ roomId: room._id });
  expect(creneau.status).toBe('BLOQUE');
  expect(creneau.blockReason).toBe('maintenance');
});

test('US-16 blocks an open date without a reason', async () => {
  await Creneau.create({ roomId: room._id, date: new Date('2030-01-07T00:00:00.000Z'), timeStart: '00:00', timeEnd: '23:59' });

  await postBlock({ date: '2030-01-07', reason: '' });

  const creneau = await Creneau.findOne({ roomId: room._id });
  expect(creneau.status).toBe('BLOQUE');
  expect(creneau.blockReason).toBe('');
});

test('US-16 refuses a date that is not open', async () => {
  const res = await postBlock({ date: '2030-01-07', reason: 'maintenance' });

  expect(decodeURIComponent(res.headers.location)).toContain("Cette date n'est pas ouverte.");
  expect(await Creneau.countDocuments({ roomId: room._id })).toBe(0);
});

test('US-16 refuses to block a reserved date', async () => {
  await Creneau.create({ roomId: room._id, date: new Date('2030-01-07T00:00:00.000Z'), timeStart: '00:00', timeEnd: '23:59', status: 'RESERVE' });

  const res = await postBlock({ date: '2030-01-07', reason: 'maintenance' });

  expect(decodeURIComponent(res.headers.location)).toContain('Blocage impossible');
  const creneau = await Creneau.findOne({ roomId: room._id });
  expect(creneau.status).toBe('RESERVE');
});

test('US-16 another agent cannot block a date of this room', async () => {
  await Creneau.create({ roomId: room._id, date: new Date('2030-01-07T00:00:00.000Z'), timeStart: '00:00', timeEnd: '23:59' });
  const other = new mongoose.Types.ObjectId().toString();

  const res = await postBlock({ date: '2030-01-07', reason: 'maintenance' }, other);

  expect(decodeURIComponent(res.headers.location)).toContain('Cette salle ne vous appartient pas.');
  const creneau = await Creneau.findOne({ roomId: room._id });
  expect(creneau.status).toBe('DISPONIBLE');
});


function unblockUrl() {
  return url() + '/debloquer';
}

function postUnblock(data, agent) {
  const id = agent || agentId;
  return request(app).post(unblockUrl()).set('x-test-agent-id', id).type('form').send({ agentId: id, ...data });
}

function blockedCreneau(dateText, reason) {
  return Creneau.create({ roomId: room._id, date: new Date(dateText + 'T00:00:00.000Z'), timeStart: '00:00', timeEnd: '23:59', status: 'BLOQUE', blockReason: reason || '' });
}

test('US-17 open date page links to the unblock page', async () => {
  const res = await get();
  expect(res.statusCode).toBe(200);
  expect(res.text).toContain('/creneaux/debloquer?agentId=' + agentId);
});

test('US-17 page lists only the blocked dates with their reason', async () => {
  await blockedCreneau('2030-01-07', 'maintenance');
  await Creneau.create({ roomId: room._id, date: new Date('2030-01-08T00:00:00.000Z'), timeStart: '00:00', timeEnd: '23:59' });

  const res = await request(app).get(unblockUrl()).set('x-test-agent-id', agentId).query({ agentId });

  expect(res.statusCode).toBe(200);
  expect(res.text).toContain('2030-01-07');
  expect(res.text).toContain('maintenance');
  expect(res.text).toContain('Débloquer cette date');
  expect(res.text).not.toContain('2030-01-08');
});

test('US-17 page says when there is no blocked date', async () => {
  const res = await request(app).get(unblockUrl()).set('x-test-agent-id', agentId).query({ agentId });
  expect(res.statusCode).toBe(200);
  expect(res.text).toContain('Aucune date bloquée.');
});

test('US-17 unblocks a blocked date and removes the reason', async () => {
  await blockedCreneau('2030-01-07', 'maintenance');

  const res = await postUnblock({ date: '2030-01-07' });

  expect(res.statusCode).toBe(302);
  expect(decodeURIComponent(res.headers.location)).toContain('Date débloquée.');
  const creneau = await Creneau.findOne({ roomId: room._id });
  expect(creneau.status).toBe('DISPONIBLE');
  expect(creneau.blockReason).toBe('');
});

test('US-17 a date unblocked is bookable again for clients', async () => {
  await blockedCreneau('2030-01-07', 'maintenance');
  const before = await request(app).get('/api/rooms/' + room._id + '/creneaux');
  expect(before.body).toHaveLength(0);

  await postUnblock({ date: '2030-01-07' });

  const after = await request(app).get('/api/rooms/' + room._id + '/creneaux');
  expect(after.body).toHaveLength(1);
});

test('US-17 refuses a date that is not blocked', async () => {
  await Creneau.create({ roomId: room._id, date: new Date('2030-01-07T00:00:00.000Z'), timeStart: '00:00', timeEnd: '23:59' });

  const res = await postUnblock({ date: '2030-01-07' });

  expect(decodeURIComponent(res.headers.location)).toContain("Cette date n'est pas bloquée.");
});

test('US-17 refuses a date that is not open', async () => {
  const res = await postUnblock({ date: '2030-01-07' });
  expect(decodeURIComponent(res.headers.location)).toContain("Cette date n'est pas bloquée.");
});

test('US-17 another agent cannot unblock a date of this room', async () => {
  await blockedCreneau('2030-01-07', 'maintenance');
  const other = new mongoose.Types.ObjectId().toString();

  const res = await postUnblock({ date: '2030-01-07' }, other);

  expect(decodeURIComponent(res.headers.location)).toContain('Cette salle ne vous appartient pas.');
  const creneau = await Creneau.findOne({ roomId: room._id });
  expect(creneau.status).toBe('BLOQUE');
});


afterEach(async () => {
  await Reservation.deleteMany({});
});

function removeUrl() {
  return url() + '/retirer';
}

function postRemove(data, agent) {
  const id = agent || agentId;
  return request(app).post(removeUrl()).set('x-test-agent-id', id).type('form').send({ agentId: id, ...data });
}

function freeCreneau(dateText, status) {
  return Creneau.create({ roomId: room._id, date: new Date(dateText + 'T00:00:00.000Z'), timeStart: '00:00', timeEnd: '23:59', status: status || 'DISPONIBLE' });
}

function makeRequest(creneau, status, reference) {
  return Reservation.create({
    reference: reference,
    clientId: new mongoose.Types.ObjectId(),
    roomId: room._id,
    guests: 10,
    amount: 100,
    status: status,
    creneaux: [creneau._id],
  });
}

test('US-18 open date page links to the remove page', async () => {
  const res = await get();
  expect(res.statusCode).toBe(200);
  expect(res.text).toContain('/creneaux/retirer?agentId=' + agentId);
});

test('US-18 page lists only the free dates', async () => {
  await freeCreneau('2030-01-07');
  await freeCreneau('2030-01-08', 'BLOQUE');

  const res = await request(app).get(removeUrl()).set('x-test-agent-id', agentId).query({ agentId });

  expect(res.statusCode).toBe(200);
  expect(res.text).toContain('2030-01-07');
  expect(res.text).toContain('Retirer cette date');
  expect(res.text).not.toContain('2030-01-08');
});

test('US-18 page says when there is no free date', async () => {
  const res = await request(app).get(removeUrl()).set('x-test-agent-id', agentId).query({ agentId });
  expect(res.statusCode).toBe(200);
  expect(res.text).toContain('Aucune date libre à retirer.');
});

test('US-18 removes a free date', async () => {
  await freeCreneau('2030-01-07');

  const res = await postRemove({ date: '2030-01-07' });

  expect(res.statusCode).toBe(302);
  expect(decodeURIComponent(res.headers.location)).toContain('Date retirée.');
  expect(await Creneau.countDocuments({ roomId: room._id })).toBe(0);
});

test('US-18 a removed date is no longer proposed to clients', async () => {
  await freeCreneau('2030-01-07');
  await postRemove({ date: '2030-01-07' });

  const res = await request(app).get('/api/rooms/' + room._id + '/creneaux');
  expect(res.body).toHaveLength(0);
});

test('US-18 refuses a date that is not open', async () => {
  const res = await postRemove({ date: '2030-01-07' });
  expect(decodeURIComponent(res.headers.location)).toContain("Cette date n'est pas ouverte.");
});

test('US-18 refuses a reserved date', async () => {
  await freeCreneau('2030-01-07', 'RESERVE');

  const res = await postRemove({ date: '2030-01-07' });

  expect(decodeURIComponent(res.headers.location)).toContain('Retrait impossible');
  expect(await Creneau.countDocuments({ roomId: room._id })).toBe(1);
});

test('US-18 refuses a date with a pending request', async () => {
  const creneau = await freeCreneau('2030-01-07');
  await makeRequest(creneau, 'EN_ATTENTE', 'RES-V1');

  const res = await postRemove({ date: '2030-01-07' });

  expect(decodeURIComponent(res.headers.location)).toContain('Retrait impossible : une demande est en attente, validée ou payée ce jour-là.');
  expect(await Creneau.countDocuments({ roomId: room._id })).toBe(1);
});

test('US-18 allows removing a date with only a refused request', async () => {
  const creneau = await freeCreneau('2030-01-07');
  await makeRequest(creneau, 'REFUSEE', 'RES-V2');

  const res = await postRemove({ date: '2030-01-07' });

  expect(decodeURIComponent(res.headers.location)).toContain('Date retirée.');
  expect(await Creneau.countDocuments({ roomId: room._id })).toBe(0);
});

test('US-18 another agent cannot remove a date of this room', async () => {
  await freeCreneau('2030-01-07');
  const other = new mongoose.Types.ObjectId().toString();

  const res = await postRemove({ date: '2030-01-07' }, other);

  expect(decodeURIComponent(res.headers.location)).toContain('Cette salle ne vous appartient pas.');
  expect(await Creneau.countDocuments({ roomId: room._id })).toBe(1);
});


function calendarUrl() {
  return url() + '/calendrier';
}

function getCalendar(query, agent) {
  const id = agent || agentId;
  return request(app).get(calendarUrl()).set('x-test-agent-id', id).query({ agentId: id, ...query });
}

test('US-19 open date page links to the calendar', async () => {
  const res = await get();
  expect(res.statusCode).toBe(200);
  expect(res.text).toContain('/creneaux/calendrier?agentId=' + agentId);
});

test('US-19 calendar shows the room name, the month and the legend', async () => {
  const res = await getCalendar({ month: '2030-01' });
  expect(res.statusCode).toBe(200);
  expect(res.text).toContain('Calendrier · Salle Carthage');
  expect(res.text).toContain('Janvier 2030');
  expect(res.text).toContain('Libre : bordure pleine');
  expect(res.text).toContain('Non ouvert : pointillés');
});

test('US-19 calendar shows free, reserved, blocked and not open days', async () => {
  await freeCreneau('2030-01-07');
  await freeCreneau('2030-01-08', 'RESERVE');
  await freeCreneau('2030-01-09', 'BLOQUE');

  const res = await getCalendar({ month: '2030-01' });

  expect(res.text).toContain('class="libre ');
  expect(res.text).toContain('class="reserve ');
  expect(res.text).toContain('class="bloque ');
  expect(res.text).toContain('class="non-ouvert ');
});

test('US-19 calendar gives the right state to each day', async () => {
  await freeCreneau('2030-01-07');
  await freeCreneau('2030-01-08', 'RESERVE');
  await freeCreneau('2030-01-09', 'BLOQUE');

  const calendar = await require('../src/services/creneauService').getCalendar(agentId, room._id, '2030-01', '');
  const days = calendar.weeks.flat().filter(cell => cell !== null);

  expect(days).toHaveLength(31);
  expect(days.find(day => day.date === '2030-01-07').state).toBe('libre');
  expect(days.find(day => day.date === '2030-01-08').state).toBe('reserve');
  expect(days.find(day => day.date === '2030-01-09').state).toBe('bloque');
  expect(days.find(day => day.date === '2030-01-10').state).toBe('non-ouvert');
  expect(calendar.weeks.every(week => week.length === 7)).toBe(true);
});

test('US-19 calendar starts the week on Monday', async () => {
  const calendar = await require('../src/services/creneauService').getCalendar(agentId, room._id, '2030-01', '');
  // le 1er janvier 2030 est un mardi : une case vide avant
  expect(calendar.weeks[0][0]).toBe(null);
  expect(calendar.weeks[0][1].date).toBe('2030-01-01');
});

test('US-19 calendar has links to the previous and next month', async () => {
  const res = await getCalendar({ month: '2030-01' });
  expect(res.text).toContain('month=2029-12');
  expect(res.text).toContain('month=2030-02');
});

test('US-19 calendar only shows the dates of this room', async () => {
  const otherRoom = await Room.create({ agentId, name: 'Autre salle', description: 'Autre', address: 'Tunis', capacity: 10, pricePerHour: 50, isPublished: true });
  await Creneau.create({ roomId: otherRoom._id, date: new Date('2030-01-07T00:00:00.000Z'), timeStart: '00:00', timeEnd: '23:59' });

  const res = await getCalendar({ month: '2030-01' });

  expect(res.text).not.toContain('class="libre ');
});

test('US-19 selected free day shows its state and the actions', async () => {
  await freeCreneau('2030-01-07');
  const res = await getCalendar({ month: '2030-01', day: '2030-01-07' });
  expect(res.text).toContain('Lundi 7 janvier : libre');
  expect(res.text).toContain('Bloquer cette date');
  expect(res.text).toContain('Retirer cette date');
});

test('US-19 selected blocked day shows the reason', async () => {
  await Creneau.create({ roomId: room._id, date: new Date('2030-01-08T00:00:00.000Z'), timeStart: '00:00', timeEnd: '23:59', status: 'BLOQUE', blockReason: 'maintenance' });
  const res = await getCalendar({ month: '2030-01', day: '2030-01-08' });
  expect(res.text).toContain('Mardi 8 janvier : bloqué');
  expect(res.text).toContain('Raison : maintenance');
  expect(res.text).toContain('Débloquer cette date');
});

test('US-19 selected reserved day says it is reserved', async () => {
  await freeCreneau('2030-01-09', 'RESERVE');
  const res = await getCalendar({ month: '2030-01', day: '2030-01-09' });
  expect(res.text).toContain('Mercredi 9 janvier : réservé');
  expect(res.text).toContain('Cette date est réservée.');
});

test('US-19 selected day not open offers to open it', async () => {
  const res = await getCalendar({ month: '2030-01', day: '2030-01-10' });
  expect(res.text).toContain('Jeudi 10 janvier : non ouvert');
  expect(res.text).toContain('Ouvrir cette date');
});

test('US-19 an invalid month does not break the page', async () => {
  const res = await getCalendar({ month: 'abc' });
  expect(res.statusCode).toBe(200);
});

test('US-19 another agent cannot see the calendar of this room', async () => {
  const other = new mongoose.Types.ObjectId().toString();
  const res = await getCalendar({ month: '2030-01' }, other);
  expect(res.statusCode).toBe(403);
});
