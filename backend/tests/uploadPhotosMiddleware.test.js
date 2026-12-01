// Tests du middleware seul (sans base de données) : format, taille, nombre.
const express = require('express');
const request = require('supertest');
const uploadPhotos = require('../src/middlewares/uploadPhotos');

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 1)]);

const app = express();
app.post('/photos', uploadPhotos, (req, res) => res.json({ count: req.photoFiles.length }));

const send = (files) => {
  const req = request(app).post('/photos');
  files.forEach((f) => req.attach('photos', f.buffer, { filename: f.name, contentType: f.type }));
  return req;
};

test('accepte jusqu\'à 5 PNG valides', async () => {
  const res = await send(Array.from({ length: 5 }, (_, i) => ({ buffer: PNG, name: `${i}.png`, type: 'image/png' })));
  expect(res.status).toBe(200);
  expect(res.body.count).toBe(5);
});

test('refuse un GIF', async () => {
  const res = await send([{ buffer: Buffer.from('GIF89a'), name: 'a.gif', type: 'image/gif' }]);
  expect(res.status).toBe(400);
  expect(res.body.message).toMatch(/Format refusé/);
});

test('refuse un faux PNG', async () => {
  const res = await send([{ buffer: Buffer.from('not an image'), name: 'a.png', type: 'image/png' }]);
  expect(res.status).toBe(400);
});

test('refuse plus de 2 Mo (413)', async () => {
  const big = Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]);
  const res = await send([{ buffer: big, name: 'big.png', type: 'image/png' }]);
  expect(res.status).toBe(413);
});

test('refuse 6 fichiers', async () => {
  const res = await send(Array.from({ length: 6 }, (_, i) => ({ buffer: PNG, name: `${i}.png`, type: 'image/png' })));
  expect(res.status).toBe(400);
  expect(res.body.message).toBe('Vous pouvez envoyer 5 photos au maximum.');
});

test('refuse une requête sans fichier', async () => {
  const res = await request(app).post('/photos').send({});
  expect(res.status).toBe(400);
  expect(res.body.message).toBe('Aucune photo envoyée.');
});
