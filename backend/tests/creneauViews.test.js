const mongoose = require('mongoose');
const os = require('node:os');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const Room = require('../src/models/Room');
const Creneau = require('../src/models/Creneau');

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
  expect(res.text).not.toContain('Ouvrir des jours récurrents');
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
