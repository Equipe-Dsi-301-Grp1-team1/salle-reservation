const mongoose = require('mongoose');
const os = require('node:os');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const Room = require('../src/models/Room');
const Creneau = require('../src/models/Creneau');
const creneauService = require('../src/services/creneauService');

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

function makeCreneau(dateText, status) {
  return Creneau.create({
    roomId: room._id,
    date: new Date(dateText),
    timeStart: '00:00',
    timeEnd: '23:59',
    status: status || 'DISPONIBLE',
  });
}

test('creneaux are stored in the creneaux collection', () => {
  expect(Creneau.collection.name).toBe('creneaux');
});

test('open a date creates one creneau for the whole day', async () => {
  const creneau = await creneauService.openDate(agentId, room._id, '2030-01-07');

  expect(creneau.status).toBe('DISPONIBLE');
  expect(creneau.timeStart).toBe('00:00');
  expect(creneau.timeEnd).toBe('23:59');
  expect(await Creneau.countDocuments({ roomId: room._id })).toBe(1);
});

test('open a past date is refused', async () => {
  await expect(
    creneauService.openDate(agentId, room._id, '2020-01-07')
  ).rejects.toMatchObject({
    status: 400,
    message: "Date passée : impossible de l'ouvrir.",
  });
});

test('open the same date twice is refused', async () => {
  await creneauService.openDate(agentId, room._id, '2030-01-07');

  await expect(
    creneauService.openDate(agentId, room._id, '2030-01-07')
  ).rejects.toMatchObject({ status: 409 });

  expect(await Creneau.countDocuments({ roomId: room._id })).toBe(1);
});

test('another agent cannot open a date', async () => {
  const other = new mongoose.Types.ObjectId().toString();

  await expect(
    creneauService.openDate(other, room._id, '2030-01-07')
  ).rejects.toMatchObject({ status: 403 });
});

test('client api lists only the available dates', async () => {
  await makeCreneau('2030-01-07');
  await makeCreneau('2030-01-08', 'BLOQUE');

  const res = await request(app).get(`/api/rooms/${room._id}/creneaux`);

  expect(res.statusCode).toBe(200);
  expect(res.body).toHaveLength(1);
});

test('client api gives the rooms available on a date', async () => {
  await makeCreneau('2030-01-07');

  const res = await request(app).get(
    '/api/creneaux/rooms?date=2030-01-07'
  );

  expect(res.body).toEqual([room._id.toString()]);
});
