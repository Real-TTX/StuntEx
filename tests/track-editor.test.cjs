const test = require('node:test');
const assert = require('node:assert/strict');
require('../stunts/physics.js');
require('../stunts/track-editor-data.js');
const editor = globalThis.StuntExCustomTrack;

test('named courses round-trip independently; geometry and ramp edits change their best-time IDs', () => {
  const entries = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value) }
  });
  try {
    assert.equal(editor.library().selected, null);
    const design = editor.template();
    const first = editor.save(design);
    const initial = editor.load();
    assert.equal(initial.name, 'Höhenring');
    assert.ok(initial.path.some(p => p[1] > 2));
    design.name = 'Meine Runde';
    const second = editor.save(design);
    assert.notEqual(first, second);
    assert.equal(editor.load().id, initial.id, 'renaming does not change the road');
    assert.equal(editor.load(first).name, 'Höhenring');
    assert.equal(editor.load(second).name, 'Meine Runde');
    assert.equal(editor.load('unknown-key'), null);
    design.points[0].ramp = false;
    editor.save(design, second);
    const flat = editor.load();
    assert.notEqual(flat.id, initial.id);
    assert.ok(flat.path.every(p => p[1] === 0));
    design.points[2].x += 10;
    editor.save(design, second);
    assert.notEqual(editor.load().id, flat.id);
    assert.equal(editor.library().tracks.length, 2);
    const previous = editor.library().tracks.find(t => t.key === first);
    editor.save(previous, first);
    assert.equal(editor.load().id, initial.id);
  } finally { delete globalThis.localStorage; }
});

test('crossed and degenerate courses cannot replace a drivable track', () => {
  const track = { name: 'Kreuzung', points: [[50,50], [250,250], [50,250], [250,50]].map(([x,z]) => ({ x, z, ramp: false })) };
  assert.ok(editor.issue(track));
  assert.throws(() => editor.build(track));
  const overlap = editor.template();
  overlap.points[1] = { ...overlap.points[0] };
  assert.ok(editor.issue(overlap));
  assert.throws(() => editor.build(overlap));
});
