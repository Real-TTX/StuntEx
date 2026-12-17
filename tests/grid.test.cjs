const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
for (const name of ['cars', 'rivals', 'grid']) require('../stunts/' + name + '.js');

const { parse, encode, standings } = StuntExGrid;
const { drivers } = StuntExRivals;

test('default field, individual choices and existing single-rival links remain independent', () => {
  const field = parse();
  assert.equal(encode(field), 'mila:rally,nico:muscle,tara:turbo,juri:prototype');
  assert.deepEqual(field.map(r => r.number), [11, 22, 33, 44]);
  assert.equal(encode(parse(null, 'nico')), 'nico:apex');
  field[1].car = 'roadster';
  assert.equal(encode(parse(encode(field), 'mila')), 'mila:rally,nico:roadster,tara:turbo,juri:prototype');
  assert.equal(parse()[1].car, 'muscle');
  assert.equal(drivers[1].car, 'apex');
});

test('all 32 driver and car combinations work, including a one-make race', () => {
  for (const { id } of StuntExCars) {
    const config = drivers.map(driver => driver.id + ':' + id).join(',');
    const field = parse(config);
    assert.equal(encode(field), config);
    assert.equal(new Set(field.map(driver => driver.color)).size, 4);
    assert.equal(new Set(field.map(driver => driver.number)).size, 4);
  }
});

test('invalid choices and duplicate drivers cannot produce phantom opponents', () => {
  assert.equal(encode(parse('x:apex,mila:rally,mila:formula,nico:frog,juri:turbo,tara:apex:x')), 'mila:rally,juri:turbo');
  assert.equal(encode(parse([], 'tara')), 'tara:apex');
  assert.deepEqual(parse('mila:__proto__,constructor:apex'), parse());
  assert.equal(encode(parse('juri:roadster', 'nico')), 'juri:roadster');
});

test('classification preserves finishes and uses validated gates before lane position', () => {
  const gate = { x: 0, y: 0, z: 0, dx: 0, dz: -1, halfWidth: 9 };
  const entries = [
    { id: 'outside', nextCheckpoint: 1, pos: [7, 0, 3] },
    { id: 'early', nextCheckpoint: 2, pos: [0, 0, -5], finishTime: 53.1 },
    { id: 'centre', nextCheckpoint: 1, pos: [0, 0, 4] },
    { id: 'late', nextCheckpoint: 2, pos: [0, 0, -50], finishTime: 54.2 },
    { id: 'missed', nextCheckpoint: 0, pos: [0, 0, 0] },
  ];
  const rows = standings(entries, [gate, gate]);
  assert.deepEqual(rows.map(r => r.id), ['early', 'late', 'outside', 'centre', 'missed']);
  assert.deepEqual(rows.map(r => r.rank), [1, 2, 3, 4, 5]);
  entries[3].finishTime = 53.104;
  assert.deepEqual(standings(entries, [gate, gate]).map(r => r.rank), [1, 1, 3, 4, 5]);
  assert.ok(entries.every(e => !('rank' in e)), 'recording is immutable');
});

test('inversions rank by distance along the stunt even when the cars share X/Z', () => {
  const section = {};
  const gate = { x: 1, y: 19, z: 1, section, distance: 45 };
  const rows = standings([35, 42, 40].map(distance => ({
    nextCheckpoint: 0, pos: [0, 15, 0], stunt: { section, distance },
  })), [gate]);
  assert.deepEqual(rows.map(r => r.stunt.distance), [42, 40, 35]);
});
