const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Dossier d'upload temporaire : doit être défini AVANT de charger l'application.
const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salle-uploads-'));
process.env.UPLOAD_DIR = uploadDir;

const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const Room = require('../src/models/Room');

jest.setTimeout(60000);

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);

const png = (size = 64) => Buffer.concat([PNG_HEADER, Buffer.alloc(Math.max(size - 8, 0), 1)]);
const jpg = (size = 64) => Buffer.concat([JPG_HEADER, Buffer.alloc(Math.max(size - 4, 0), 1)]);

const photosDir = path.join(uploadDir, 'rooms');
const filesOnDisk = () => (fs.existsSync(photosDir) ? fs.readdirSync(photosDir) : []);

let mongod;
let agentId;
let room;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), { runtimeAdapters: { os } });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
  fs.rmSync(uploadDir, { recursive: true, force: true });
});

beforeEach(async () => {
  agentId = new mongoose.Types.ObjectId().toString();
  room = await Room.create({
    agentId,
    name: 'Salle Carthage',
    description: 'Salle de réunion à Tunis',
    address: 'Tunis',
    capacity: 50,
    pricePerHour: 100
  });
});

afterEach(async () => {
  await Room.deleteMany({});
  fs.rmSync(photosDir, { recursive: true, force: true });
});

function post(attach, { id = room._id, agent = agentId } = {}) {
  let req = request(app).post(`/api/agent/rooms/${id}/photos`);
  if (agent) req = req.set('x-test-agent-id', agent);
  return attach(req);
}

const upload = (files, opts) =>
  post((req) => {
    files.forEach(({ buffer, name, type }) => req.attach('photos', buffer, { filename: name, contentType: type }));
    return req;
  }, opts);

const okPng = (name = 'a.png') => ({ buffer: png(), name, type: 'image/png' });
const okJpg = (name = 'b.jpg') => ({ buffer: jpg(), name, type: 'image/jpeg' });

describe('POST /api/agent/rooms/:id/photos (US-12)', () => {
  test('accepte des photos JPG et PNG, les enregistre et les rend accessibles', async () => {
    const res = await upload([okPng(), okJpg()]);

    expect(res.status).toBe(201);
    expect(res.body.photos).toHaveLength(2);
    expect(res.body.photos[0]).toMatch(/^\/uploads\/rooms\/[0-9a-f-]{36}\.png$/);
    expect(res.body.photos[1]).toMatch(/^\/uploads\/rooms\/[0-9a-f-]{36}\.jpg$/);
    expect(filesOnDisk()).toHaveLength(2);

    const saved = await Room.findById(room._id);
    expect(saved.photos).toEqual(res.body.photos);

    const file = await request(app).get(res.body.photos[0]);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toMatch(/image\/png/);
    expect(file.headers['x-content-type-options']).toBe('nosniff');
  });

  test("n'utilise jamais le nom de fichier envoyé par le client", async () => {
    const res = await upload([{ ...okPng(), name: '../../evil.png' }]);

    expect(res.status).toBe(201);
    expect(res.body.photos[0]).not.toMatch(/evil|\.\./);
    expect(filesOnDisk()).toHaveLength(1);
  });

  test('refuse un format non autorisé (GIF, PDF)', async () => {
    const gif = { buffer: Buffer.from('GIF89a-fake'), name: 'a.gif', type: 'image/gif' };
    const pdf = { buffer: Buffer.from('%PDF-1.4'), name: 'a.pdf', type: 'application/pdf' };

    for (const file of [gif, pdf]) {
      const res = await upload([file]);
      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Format refusé : seules les images JPG et PNG sont acceptées.');
    }

    expect((await Room.findById(room._id)).photos).toHaveLength(0);
    expect(filesOnDisk()).toHaveLength(0);
  });

  test("refuse un faux PNG dont le contenu n'est pas une image", async () => {
    const res = await upload([{ buffer: Buffer.from('<script>alert(1)</script>'), name: 'x.png', type: 'image/png' }]);

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Format refusé : seules les images JPG et PNG sont acceptées.');
    expect(filesOnDisk()).toHaveLength(0);
  });

  test('refuse une photo de plus de 2 Mo mais accepte exactement 2 Mo', async () => {
    const tooBig = await upload([{ buffer: png(2 * 1024 * 1024 + 1), name: 'big.png', type: 'image/png' }]);
    expect(tooBig.status).toBe(413);
    expect(tooBig.body.message).toBe('Une photo dépasse la taille maximale de 2 Mo.');
    expect(filesOnDisk()).toHaveLength(0);

    const limit = await upload([{ buffer: png(2 * 1024 * 1024), name: 'limit.png', type: 'image/png' }]);
    expect(limit.status).toBe(201);
  });

  test('refuse plus de 5 photos en un seul envoi', async () => {
    const res = await upload(Array.from({ length: 6 }, (_, i) => okPng(`p${i}.png`)));

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Vous pouvez envoyer 5 photos au maximum.');
    expect(filesOnDisk()).toHaveLength(0);
  });

  test('limite la salle à 5 photos au total', async () => {
    expect((await upload([okPng(), okPng(), okPng()])).status).toBe(201);

    const over = await upload([okPng(), okPng(), okPng()]);
    expect(over.status).toBe(400);
    expect(over.body.message).toContain('plus de 5 photos');
    expect((await Room.findById(room._id)).photos).toHaveLength(3);
    expect(filesOnDisk()).toHaveLength(3);

    const last = await upload([okPng(), okPng()]);
    expect(last.status).toBe(201);
    expect(last.body.photos).toHaveLength(5);

    expect((await upload([okPng()])).status).toBe(400);
  });

  test('deux envois simultanés ne peuvent pas dépasser 5 photos', async () => {
    const batch = () => [okPng(), okPng(), okPng()];
    const results = await Promise.all([upload(batch()), upload(batch())]);

    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 400]);
    expect((await Room.findById(room._id)).photos).toHaveLength(3);
    expect(filesOnDisk()).toHaveLength(3);
  });

  test("refuse l'envoi sur la salle d'un autre agent sans rien écrire", async () => {
    const other = new mongoose.Types.ObjectId().toString();
    const res = await upload([okPng()], { agent: other });

    expect(res.status).toBe(404);
    expect((await Room.findById(room._id)).photos).toHaveLength(0);
    expect(filesOnDisk()).toHaveLength(0);
  });

  test("refuse une requête sans photo", async () => {
    const res = await post((req) => req.send({ name: 'x' }));
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Aucune photo envoyée.');
  });

  test('refuse un mauvais nom de champ', async () => {
    const res = await post((req) => req.attach('image', png(), { filename: 'a.png', contentType: 'image/png' }));
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('« photos »');
  });

  test('refuse un identifiant de salle invalide', async () => {
    const res = await upload([okPng()], { id: 'pas-un-id' });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Identifiant de salle invalide.');
    expect(filesOnDisk()).toHaveLength(0);
  });

  test('exige une authentification agent', async () => {
    const res = await upload([okPng()], { agent: null });
    expect(res.status).toBe(401);
  });
});
