'use strict';

(function (root) {
  const { drivers } = root.StuntExRivals;
  const cars = new Set(root.StuntExCars.map(c => c.id));
  const defaults = { mila: 'rally', nico: 'muscle', tara: 'turbo', juri: 'prototype' };

  // Only ids from the game catalogue can enter the race. Keep the driver's
  // settings local to this grid so a car choice never changes another race.
  function parse(value, legacyId) {
    const entries = new Map();
    if (typeof value === 'string') {
      for (const token of value.split(',')) {
        const [id, car, extra] = token.split(':');
        const driver = drivers.find(d => d.id === id);
        if (driver && cars.has(car) && extra === undefined && !entries.has(id)) {
          entries.set(id, { ...driver, car });
        }
      }
    }
    if (entries.size) return [...entries.values()];
    const single = drivers.find(d => d.id === legacyId);
    if (single) return [{ ...single }];
    return drivers.map(driver => ({ ...driver, car: defaults[driver.id] ?? driver.car }));
  }

  function encode(entries) {
    return entries.map(({ id, car }) => id + ':' + car).join(',');
  }

  // Validated gates always take precedence. At the same gate, use progress
  // along the ribbon during an inversion, where two lanes can share X/Z.
  function remaining(entry, gates) {
    const gate = gates[entry.nextCheckpoint];
    if (!gate) return 0;
    if (gate.section && entry.stunt?.section === gate.section) {
      return Math.max(0, gate.distance - entry.stunt.distance);
    }
    const [x, y, z] = entry.pos;
    const dx = gate.x - x, dz = gate.z - z;
    if (!gate.section && Math.abs(dx * gate.dz - dz * gate.dx) <= gate.halfWidth) {
      return Math.abs(dx * gate.dx + dz * gate.dz);
    }
    return Math.hypot(dx, gate.y - y, dz);
  }

  function standings(entries, gates) {
    const rows = entries.map(entry => ({ ...entry, remaining: remaining(entry, gates) }));
    rows.sort((a, b) => {
      if (a.finishTime != null || b.finishTime != null) {
        return (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity);
      }
      return b.nextCheckpoint - a.nextCheckpoint || a.remaining - b.remaining;
    });
    rows.forEach((row, i) => {
      const prev = rows[i - 1];
      row.rank = row.finishTime != null && prev && Math.round(row.finishTime * 100) === Math.round(prev.finishTime * 100)
        ? prev.rank : i + 1;
    });
    return rows;
  }

  root.StuntExGrid = { parse, encode, standings };
})(globalThis);
