const test = require('node:test');
const assert = require('node:assert/strict');
require('../stunts/math.js');
require('../stunts/physics.js');
require('../stunts/stunt-course.js');
require('../stunts/free-track.js');
require('../stunts/track-editor-data.js');
const editor = globalThis.StuntExCustomTrack;

test('steel deck and asphalt textures stay aligned with the road on built-in and custom stunts', () => {
  const design = editor.stuntTemplate();
  const full = editor.build(design);
  for (const p of design.points) if (p.stunt !== 'jump') delete p.stunt;
  for (const course of [StuntExTracks.hochofen, full, editor.build(design)]) {
    let asphalt = 0, deck = 0;
    for (const item of course.layout.place.filter(p => p.kind === 'track')) {
      const { roadUV, prims } = course.shapes[item.shape];
      assert.equal(roadUV.length, prims.length * 12);
      assert.ok(roadUV.every(Number.isFinite));
      for (let i = 0; i < roadUV.length; i += 12) {
        const u = roadUV[i], right = roadUV[i + 2];
        if (right === u) continue; // side walls
        assert.ok(u >= 0 && u < right && right <= 1);
        assert.ok(roadUV[i + 5] > roadUV[i + 1]);
        if (u >= .5) ++deck;
        else { assert.ok(right <= .5); ++asphalt; }
      }
    }
    assert.ok(deck > 0 && asphalt > 0);
    for (const item of course.layout.place.filter(p => /^(steel-|ski-jumps)/.test(p.shape))) {
      assert.equal(item.kind, 'fence');
      assert.ok(course.shapes[item.shape].verts.every(v => v.every(Number.isFinite)));
    }
  }
});

test('editor measures the usable straight between corners and identifies each stunt layout', () => {
  const design = editor.stuntTemplate();
  const full = editor.build(design);
  assert.deepEqual(full.stunts.map(s => s.kind), ['loop', 'roll']);
  assert.equal(full.layout.jumps.length, 2);
  for (const section of full.stunts) {
    assert.ok(section.frames.some(f => f.up[1] < -.999));
    assert.ok(full.checkpoints.some(g => g.section === section));
    for (const [i, frame] of section.frames.entries()) {
      const p = full.path[section.startIndex + i];
      assert.ok(p.every((v, j) => Math.abs(v - frame.centre[j]) < 1e-6));
    }
  }
  design.points[1].stunt = 'roll';
  assert.ok(editor.span(design, 1) < editor.minimum.roll);
  assert.throws(() => editor.build(design), /Schraube.*370/);
  design.points[1].stunt = 'loop';
  assert.notEqual(editor.build(design).id, full.id);
  design.points.forEach(p => { if (p.stunt !== 'jump') delete p.stunt; });
  const jumpOnly = editor.build(design);
  assert.equal(jumpOnly.layout.jumps.length, 1);
  assert.ok(jumpOnly.path.some(p => p[1] >= 3.59));
  assert.equal(jumpOnly.stunts.length, 0);
});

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
