const test = require('node:test');
const assert = require('node:assert/strict');

global.window = global;
global.ImageData = class {
  constructor(w, h) { this.data = new Uint8ClampedArray(w * h * 4); }
};
for (const name of ['math', 'physics', 'assets', 'game', 'stunt-course', 'free-track', 'track-editor-data', 'free-assets', 'contacts', 'rivals']) {
  require('../stunts/' + name + '.js');
}

const { Rival, drivers, getDriver } = StuntExRivals;
const tightTrack = StuntExCustomTrack.build({
  name: 'Kurzdreieck',
  points: [[100, 100], [140, 100], [120, 135]].map(([x, z]) => ({ x, z, ramp: true })),
});

function grid(track) {
  const assets = new StuntExAssets().load(track);
  const collision = StuntsGame.buildCollision(assets, track.layout);
  return {
    player: { pos: track.path[0].slice(0, 3) },
    opponent: driver => new Rival(track, driver, assets.loadCar(driver.car), collision),
  };
}

for (const track of [...Object.values(StuntExTracks), StuntExCustomTrack.build(StuntExCustomTrack.template()),
  StuntExCustomTrack.build(StuntExCustomTrack.stuntTemplate()), tightTrack]) {
  test('all four rivals finish ' + track.name + ' in difficulty order', t => {
    const { player, opponent } = grid(track);
    let slower = Infinity;
    for (const driver of drivers) {
      const rival = opponent(driver);
      let maxAir = 0, braked = false;
      const guides = new Set(), jumps = new Set(), entries = new Map(), exits = new Set();
      for (let frame = 1; frame <= 180 * 30 && rival.finishTime === null; frame++) {
        rival.advanceTo(frame / 30, player);
        maxAir = Math.max(maxAir, rival.car.airTime);
        if (rival.nextCheckpoint > 0 && rival.braking) braked = true;
        const stunt = rival.car.stunt;
        if (stunt) {
          const section = stunt.section;
          if (!entries.has(section)) entries.set(section, stunt.speed);
          if (rival.car.local([0, 1, 0])[1] < -.8) guides.add(section.kind);
          if (stunt.distance > section.length * .6 && rival.braking) exits.add(section);
        }
        if (rival.car.airTime > .5 && Math.abs(rival.car.vel[0]) > 5) jumps.add(Math.sign(rival.car.vel[0]));
      }
      const finish = rival.finishTime;
      assert.ok(finish > 0 && finish < slower, driver.name + ' must finish faster than the preceding difficulty');
      assert.equal(rival.nextCheckpoint, track.checkpoints.length);
      assert.equal(rival.recoveries, 0);
      assert.ok(braked, driver.name + ' needs to brake for the bends');
      if (track === StuntExTracks.kupfergrat) assert.ok(maxAir > .12, driver.name + ' should clear the crest');
      if (track.stunts?.length) {
        assert.deepEqual(guides, new Set(['loop', 'roll']), 'complete both inversions without recovery');
        for (const section of track.stunts) {
          assert.ok(entries.get(section) > (section.kind === 'loop' ? 30 : 25), driver.name + ' builds entry speed before ' + section.kind);
          assert.ok(exits.has(section), driver.name + ' brakes on the exit of ' + section.kind);
        }
      }
      if (track === StuntExTracks.hochofen) {
        assert.deepEqual(jumps, new Set([-1, 1]), 'fly off the eastbound and westbound jumps');
      }
      rival.advanceTo(finish + 5, player);
      assert.equal(rival.finishTime, finish, 'coasting after the line cannot change the result');
      assert.equal(rival.playerAhead({ car: player, nextCheckpoint: 0 }), false);
      assert.deepEqual(player.pos, track.path[0].slice(0, 3), 'the stationary start marker remains fixed');
      slower = finish;
      t.diagnostic(driver.name + ' ' + finish.toFixed(2) + ' s');
    }
  });
}

for (const [kind, brakeAt, rail] of [['loop', 37], ['roll', 38], ['roll', 22, true]]) {
  test('a rival that loses grip in the ' + kind + ' hits the ' + (rail ? 'rail' : 'ground') + ', then takes a new run-up', t => {
    const track = StuntExTracks.hochofen;
    const { player, opponent } = grid(track);
    const rival = opponent(getDriver('mila'));
    const input = rival.input.bind(rival);
    // Request a genuine braking mistake on the first attempt. The test
    // never changes tyre contact, position or speed directly.
    rival.input = function (other) {
      const state = this.car.stunt;
      if (!this.recoveries && state?.section.kind === kind && state.distance > brakeAt) {
        return { steer: 0, throttle: 0, brake: 1 };
      }
      return input(other);
    };
    let fallTime = 0, secondEntry = 0, impactAt = null, recoveredAt = null, impacts = 0;
    for (let frame = 1; frame <= 180 * 30 && rival.finishTime === null; frame++) {
      rival.advanceTo(frame / 30, player);
      if (rival.car.stuntFall) {
        assert.equal(rival.recoveries, 0, 'stay in free flight until impact');
        fallTime = rival.car.stuntFall.time;
      }
      if (fallTime && !rival.car.stuntFall && impactAt === null) {
        impactAt = rival.time;
        assert.equal(rival.recoveries, 0, 'the first impact must not reset the car');
        assert.equal(rival.car.crashed, false);
      }
      if (rival.car.tumble) {
        impacts = Math.max(impacts, rival.car.tumble.impacts);
        assert.equal(rival.recoveries, 0, 'allow the body to bounce and settle before resetting');
      }
      if (rival.recoveries && recoveredAt === null) recoveredAt = rival.time;
      if (rival.recoveries && !secondEntry && rival.car.stunt?.section.kind === kind) {
        secondEntry = rival.car.stunt.speed;
      }
    }
    if (rail) assert.ok(fallTime > .2 && fallTime < .5, 'a glancing impact with the edge precedes the ground');
    else assert.ok(fallTime > .5, 'the car must visibly detach from the road');
    assert.ok(impacts > 1, 'follow the first impact through at least one rebound');
    assert.equal(rival.recoveries, 1);
    assert.ok(impactAt !== null && recoveredAt - impactAt >= 1.95, 'show the rebound before recovering');
    assert.ok(secondEntry > (kind === 'loop' ? 30 : 25), 'checkpoint allows a fresh approach');
    assert.ok(rival.finishTime > 0 && rival.nextCheckpoint === track.checkpoints.length);
    t.diagnostic('fall ' + fallTime.toFixed(2) + ' s, impact to recovery ' + (recoveredAt - impactAt).toFixed(2) +
      ' s, second entry ' + secondEntry.toFixed(1) + ' m/s');
  });
}

test('a rival landing on its wheels retries a missed inversion, but continues after a clean landing', () => {
  const track = StuntExTracks.hochofen;
  const { player, opponent } = grid(track);
  const rival = opponent(getDriver('nico'));
  const section = track.stunts[0];
  rival.nextCheckpoint = track.checkpoints.findIndex(g => g.section === section);
  assert.equal(rival.settling({ section }, player), true);
  rival.time += 2.1;
  assert.equal(rival.settling(null, player), true);
  assert.equal(rival.recoveries, 1);
  assert.equal(rival.nextCheckpoint, 0);
  rival.nextCheckpoint = track.checkpoints.findLastIndex(g => g.section === section) + 1;
  assert.equal(rival.settling({ section }, player), false);
  assert.equal(rival.recoveries, 1);
});

test('a fresh impact wakes a resting rival and postpones recovery until it settles again', () => {
  const { opponent } = grid(StuntExTrack);
  const rival = opponent(getDriver('nico'));
  const player = opponent(getDriver('tara')).car;
  rival.car.reset([0, 1.2, -4.1], 0);
  rival.car.q = Q.axisAngle([0, 0, 1], Math.PI);
  rival.car.tumble = { time: 0, impacts: 1, resting: true, quiet: 1 };
  player.reset([0, .06, 0], 0);
  player.vel = [0, 0, -12];
  assert.equal(rival.settling(null, player), true);
  rival.time += 1.9;
  assert.ok(StuntExContacts.resolve(player, rival.car));
  assert.equal(rival.car.tumble.resting, false);
  assert.equal(rival.car.tumble.quiet, 0);
  assert.ok(V.len(rival.car.vel) > 1);
  rival.time += .2;
  assert.equal(rival.settling(null, player), true);
  assert.equal(rival.recoveries, 0);
  rival.car.tumble.resting = true;
  rival.settling(null, player);
  rival.time += .75;
  rival.settling(null, player);
  assert.equal(rival.recoveries, 1);
  assert.equal(rival.recovery, null);
});

test('the staggered grid, launch delay, replay frames and restart use the race clock', () => {
  const { player, opponent } = grid(StuntExTrack);
  const driver = getDriver('nico');
  assert.equal(getDriver('unknown'), driver);
  const rival = opponent(driver);
  const start = rival.snapshot();
  assert.ok(V.len(V.sub(start.pos, player.pos)) > 4);
  rival.advanceTo(driver.reaction / 2, player);
  assert.deepEqual(rival.snapshot(), start);
  rival.advanceTo(4, player);
  const after = rival.snapshot();
  assert.notDeepEqual(after.pos, start.pos);
  assert.equal(rival.playerAhead({ car: player, nextCheckpoint: rival.nextCheckpoint + 1 }), true);
  assert.equal(rival.playerAhead({ car: player, nextCheckpoint: rival.nextCheckpoint }), false);
  rival.restart();
  assert.equal(rival.time, 0);
  assert.equal(rival.nextCheckpoint, 0);
  assert.equal(rival.finishTime, null);
  assert.deepEqual(rival.snapshot(), start);
  for (let frame = 1; frame <= 4 * 47; frame++) rival.advanceTo(frame / 47, player);
  assert.deepEqual(rival.snapshot(), after, 'varying the frame rate must not alter steering or acceleration');
});

test('replays interpolate the recorded rival without changing the race or simulating another lap', () => {
  const { player, opponent } = grid(StuntExTrack);
  const rival = opponent(getDriver('tara'));
  const start = rival.snapshot();
  rival.advanceTo(2, player);
  const end = rival.snapshot();
  let position, braking;
  const model = {
    position: { set(...pos) { position = pos; }, distanceTo: () => 10 },
    quaternion: { set() {} }, wheels: [], setBraking(active) { braking = active; },
  };
  const data = {};
  rival.addModel({ carModel: () => model, scene: { add() {} } }, data);
  assert.equal(data.livery, rival.driver.color);
  rival.present({
    mode: 'replay', replay: { i: 0, t: 1 }, rec: [{ t: 0, rival: start }, { t: 2, rival: end }],
  }, {});
  assert.deepEqual(position, V.lerp(start.pos, end.pos, .5));
  assert.equal(braking, start.braking);
  assert.deepEqual(rival.snapshot(), end);
  const afterRecovery = { ...start, recoveries: 1 };
  rival.present({
    mode: 'replay', replay: { i: 0, t: 2.01 }, rec: [{ t: 2, rival: end }, { t: 2.03, rival: afterRecovery }],
  }, {});
  assert.deepEqual(position, end.pos, 'recovery does not interpolate a flight back to the grid');
});
