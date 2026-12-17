'use strict';

// Shared telemetry for the 3D cockpit and the animated exterior shift overlay.
(function (root) {
  const tau = Math.PI * 2;
  const dark = '#090c10', white = '#edf2ee';
  const clamp = x => Math.max(0, Math.min(1, x));
  const inks = {
    apex: '#ffb759', sprint: '#84ffca', roadster: '#f5e1b5', turbo: '#6fffea',
    muscle: '#ffae55', rally: '#c4f1ff', formula: '#ffe859', prototype: '#ff6653',
  };

  function gradient(c, x1, y1, x2, y2, ...colors) {
    const g = c.createLinearGradient(x1, y1, x2, y2);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  }
  function shade(c, y, h, ...colors) { return gradient(c, 0, y, 0, y + h, ...colors); }
  function chrome(c, y, h) {
    return shade(c, y, h, '#ebf1f3', '#777f86', '#394047', '#eff1e9', '#858786', '#333537');
  }
  function metal(c, y, h) { return shade(c, y, h, '#637079', '#373b40', '#25272d', '#171b20'); }
  function paint(c, fill, stroke, weight = 1) {
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = weight; c.stroke(); }
  }
  function box(c, x, y, w, h, r, ...style) {
    c.beginPath();
    if (r && c.roundRect) c.roundRect(x, y, w, h, r);
    else c.rect(x, y, w, h);
    paint(c, ...style);
  }
  function circle(c, x, y, r, ...style) {
    c.beginPath(); c.arc(x, y, r, 0, tau);
    paint(c, ...style);
  }
  function polygon(c, points, ...style) {
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath();
    paint(c, ...style);
  }
  function line(c, x, y, u, v, color, width = 1) {
    c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); paint(c, null, color, width);
  }
  function text(c, value, x, y, size, color = white, font = 'bold', face = 'Arial') {
    c.fillStyle = color;
    c.font = font + ' ' + size + 'px ' + face + ', sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(value, x, y);
  }
  function screw(c, x, y, r = 4) {
    circle(c, x, y, r, chrome(c, y - r, r * 2), dark, 1.5);
    line(c, x - r * .6, y + 1, x + r * .6, y - 1, '#161b21', 1.7);
  }
  function switchCap(c, x, y, r, color) {
    circle(c, x, y, r + 4, '#030508', '#7b858b', 1.4);
    circle(c, x, y, r, color, '#0f1720', 2);
    c.beginPath(); c.arc(x, y, r - 2.5, 3.45, 5.85);
    paint(c, null, '#ffffff85', 2);
    c.beginPath(); c.arc(x, y, r - 2, .3, 2.9);
    paint(c, null, '#00000066', 3);
  }

  // A deterministic texture has no flicker when the screen rotates.
  function grain(c, x, y, w, h, wood) {
    let n = 82413;
    const random = () => (n = (n * 16807) % 2147483647) / 2147483647;
    if (wood) {
      for (let i = 0; i < 145; ++i) {
        const yy = y + random() * h, bow = random() * 14;
        c.beginPath(); c.moveTo(x, yy);
        c.bezierCurveTo(x + w * .3, yy - bow, x + w * .5, yy + bow, x + w, yy);
        paint(c, null, i % 2 ? '#280d0250' : '#ffc98d35', .5 + random() * 1.4);
      }
    } else {
      for (let i = 0; i < w * h / 20; ++i) {
        c.fillStyle = i % 2 ? '#e5e9f114' : '#0708082b';
        c.fillRect(x + random() * w, y + random() * h, 2, 1);
      }
    }
  }
  function weave(c, x, y, w, h) {
    for (let j = 0; j < h - 4; j += 4) {
      c.fillStyle = j % 8 ? '#ffffff0e' : '#00000040';
      for (let i = j % 12; i < w - 8; i += 12) c.fillRect(x + i, y + j, 8, 3);
    }
  }

  // A physical needle always points at the tick of the corresponding scale.
  const angle = f => (clamp(f) - .5) * 4.65;
  function gauge(c, x, y, r, unit, step, count, light, tint, limit = Infinity) {
    const marks = light ? '#19212b' : '#f5f5e5';
    circle(c, x, y, r + 4, '#040507', '#585756', 1);
    circle(c, x, y, r, chrome(c, y - r, 2 * r));
    const face = light ? ['#a8a799', '#edeada', '#fffaeb'] : ['#06080b', '#151b22', '#20272f'];
    circle(c, x, y, r - 5, shade(c, y - r, r * 2, ...face), '#18181c', 2.6);
    circle(c, x, y, r - 9, null, light ? '#939089' : '#414c5b');
    for (let i = 0; i <= count * 5; i++) {
      const t = i / (count * 5), u = Math.sin(angle(t)), v = -Math.cos(angle(t));
      const color = t >= limit ? '#ff4a31' : marks;
      const a = r - 11, b = a - (i % 5 ? .055 : .13) * r;
      line(c, x + u * a, y + v * a, x + u * b, y + v * b, color, i % 5 ? 1 : 2.3);
      if (i % 5 === 0) text(c, i * step / 5, x + u * r * .56, y + v * r * .56, r * .18, color);
    }
    text(c, unit, x, y + r * .31, r * .13, light ? marks : tint);
    polygon(c, [x - r * .73, y - r * .4, x - r * .33, y - r * .78, x + r * .69, y - r * .41,
      x + r * .78, y - r * .28, x - r * .66, y + r * .02], '#ffffff09');
  }

  function buttons(c, x, y, model) {
    const rally = model === 'rally';
    const names = rally ? ['IGN', 'FAN', 'AUX', 'FOG'] : ['MAX', 'A/C', 'AIR', 'REC'];
    box(c, x, y, 188, 76, 5, shade(c, y, 76, '#0e1216', '#292e30'), '#060708', 4);
    names.forEach((name, i) => {
      const xx = x + 26 + i * 45;
      text(c, name, xx, y + 13, 10.5, '#d4d7cf');
      if (rally) {
        switchCap(c, xx, y + 47, 11, '#444a51');
        box(c, xx - 4, y + 25 + i % 2 * 22, 8, 22, 3, chrome(c, y + 25, 30), dark);
        line(c, xx - 7, y + 66, xx + 7, y + 66, i % 2 ? '#6c312b' : '#7bffb0', 3);
      } else {
        box(c, xx - 17, y + 25, 34, 41, 3, metal(c, y + 24, 40), dark, 2);
        line(c, xx - 8, y + 34, xx + 8, y + 34, i === 1 ? inks[model] : '#151a21', 3);
        for (let k = 0; k < 3; ++k) line(c, xx - 12, y + 51 + k * 4, xx + 12, y + 51 + k * 4, '#11171b', 2);
      }
    });
  }

  function radio(c, x, y, vintage) {
    c.save(); c.translate(x, y);
    box(c, 0, 0, 227, 88, 8, vintage ? chrome(c, 0, 88) : '#29303a', dark, 3);
    box(c, 4, 5, 219, 77, 5, '#141817', '#54534d', 1.6);
    box(c, 49, 13, 129, 31, 1, vintage ? '#ddca95' : '#0a2522', '#080c0f', 3);
    if (vintage) {
      for (let i = 0; i <= 30; i++) {
        const xx = 56 + i * 3.8;
        line(c, xx, 18, xx, i % 6 ? 23 : 28, dark, 1);
        if (i % 6 === 0) text(c, i * 3 + 54, xx, 35, 9, dark);
      }
      line(c, 92, 12, 92, 45, '#be3524', 2.7);
    } else text(c, '◀ ◀   TAPE   ▶ ▶', 114, 30, 12, '#a2ffb5');
    for (let i = 0; i < 6; i++) {
      box(c, 50 + i * 22, 50, 18, 24, 2, metal(c, 50, 24), '#050911');
      text(c, i + 1, 59 + i * 22, 61, 11);
    }
    for (const xx of [26, 201]) {
      circle(c, xx, 43, 19, chrome(c, 24, 38), '#070b11', 2);
      circle(c, xx, 43, 13, shade(c, 30, 26, '#54565b', '#15171a'), '#282c31');
      line(c, xx, 43, xx + 5, 32, white, 1.6);
    }
    c.restore();
  }

  // The rally navigator's trip computer and the Vela's glass side console
  // both use the same in-game clock, including pauses and replay scrubbing.
  function trip(c, car, live) {
    const rally = car.model === 'rally';
    const lamp = rally ? '#ff763d' : '#bfa5ff';
    if (live) {
      const t = Math.max(0, Math.floor(car.lastTick * 10));
      const time = Math.floor(t / 600) + ':' + String(Math.floor(t / 10) % 60).padStart(2, '0') + '.' + t % 10;
      text(c, time, 82, 60, 25, lamp, 'bold', 'monospace');
      lampStrip(c, 18, 91, 190, 14, car.rpm / car.limit, 6);
      return;
    }
    box(c, -3, 0, 232, 110, rally ? 8 : 2, metal(c, 0, 110), dark, 4);
    box(c, 4, 6, 218, 97, 3, '#0f1217', '#525253', 1.5);
    text(c, rally ? 'NORD   •   CHRONO' : 'VELA    //    DIGITAL', 84, 23, 12, white, 'italic bold');
    box(c, 14, 38, 136, 43, 5, '#080708', '#424344', 2);
    for (let j = 0; j < 3; ++j) for (let i = 0; i < 3; ++i) {
      const xx = 157 + i * 20, yy = 20 + j * 20;
      box(c, xx, yy, 18, 18, 2, metal(c, yy, 18), dark);
      text(c, i + j * 3 + 1, xx + 9, yy + 10, 10, i === j ? lamp : white);
    }
  }

  function lampStrip(c, x, y, width, n, fraction, height = 8) {
    const gap = width / n;
    for (let i = 0; i < n; ++i) {
      const color = i >= n - 3 ? '#ff483d' : i >= n * .5 ? '#ffdb42' : '#45f794';
      box(c, x + gap * i, y, gap - 3, height, 2, i < n * fraction ? color : color + '29');
    }
  }
  // Only the printed surfaces of the 3D dials, displays and trim are
  // textures. The needles, rims, bezels and switches have their own depth.
  function face(kind, c, car) {
    const { model, speed, rpm, limit, label, manual, pulse } = car;
    const lamp = inks[model], digital = model === 'turbo', sport = model === 'rally';
    const light = model === 'roadster' || sport;
    switch (kind) {
      case 'speed':
      case 'rpm': {
        const rev = kind === 'rpm', n = rev ? Math.ceil(limit / 1000) : 8;
        gauge(c, 128, 128, 127, rev ? '×1000' : 'KM/H', rev ? 1 : 40,
          n, light, lamp, rev ? limit * .88 / (n * 1000) : Infinity);
        return;
      }
      case 'trip':
        trip(c, car, false); trip(c, car, true); return;
      case 'radio': radio(c, 0, 0, model === 'muscle'); return;
      case 'buttons': buttons(c, 0, 0, model); return;
      case 'wood':
        box(c, 0, 0, 1024, 112, 0, shade(c, 0, 112, '#572418', '#a35424', '#442214'));
        grain(c, 0, 0, 1024, 112, true); return;
      case 'trim': {
        const leather = model === 'roadster';
        box(c, 0, 0, 1024, 112, 0, leather ? shade(c, 0, 112, '#8e4d27', '#bd794a', '#7b3e1a') :
          shade(c, 0, 112, '#191c22', '#373b40', '#15181b'));
        if (leather) grain(c, 0, 0, 1024, 112);
        else weave(c, 0, 0, 1024, 112);
        c.setLineDash([6, 3]);
        for (const y of [9, 14]) line(c, 0, y, 1024, y, leather ? '#ffe4b2' : '#9fa9b6');
        return;
      }
      case 'badge':
        box(c, 0, 0, 300, 58, 0, shade(c, 0, 58, '#303338', '#15161b'));
        text(c, car.name, 150, 30, 30, lamp, 'italic bold'); return;
    }
    // A compact readout sits between the dials. The Vela's long VFD has
    // an illuminated rising bar tachometer in place of the two round pods.
    const rev = rpm / limit;
    const screen = sport ? '#dcebc2' : digital ? '#09152a' : '#080f14';
    const ink = sport ? '#142410' : lamp;
    box(c, 0, 0, 320, 176, 0, screen);
    if (digital) {
      for (let i = 0; i < 32; ++i) {
        const height = 8 + Math.round(1.05 * i);
        const hue = i >= 28 ? '#ff5273' : i > 18 ? '#bc80ff' : lamp;
        box(c, 9 + i * 9.5, 48 - height, 7, height, 0, i < rev * 32 ? hue : hue + '35');
      }
    } else lampStrip(c, 12, 8, 297, 12, (rev - .25) * 1.4, 14);
    const y = digital ? 104 : 84;
    text(c, speed, 108, y, 104, ink, digital ? 'bold italic' : 'bold');
    text(c, 'KM/H', 108, 151, 22, ink);
    line(c, 216, digital ? 64 : 34, 216, 157, ink, 2);
    text(c, label, 265, y, 93, pulse > .28 ? '#ff583e' : digital ? car.accent : ink);
    text(c, manual ? 'M' : 'A', 265, 151, 22, ink);
  }
  root.StuntExInstrumentFace = face;
  root.StuntExDialAngle = angle;

  // Conventional selector geometry. N is the middle of the cross channel.
  function gates(count) {
    const slots = { '-1': [46, 31], 0: [0, 0] };
    for (let i = 1; i <= count; i++) slots[i] = [46 * (Math.floor((i - 1) / 2) - 1), i % 2 ? -31 : 31];
    return slots;
  }
  function plate(c, car) {
    const { model, manual, count, accent } = car, lamp = inks[model];
    const lido = model === 'roadster', gearFace = lido || model === 'muscle' || model === 'apex';
    const panel = gearFace ? chrome(c, 0, 210) : metal(c, 0, 210);
    if (model === 'turbo') {
      polygon(c, [0, 26, 26, 1, 183, 1, 209, 26, 209, 183, 183, 209, 26, 209, 0, 183], panel, dark, 3);
      for (let i = 0; i < 3; ++i) {
        line(c, 5 + i * 4, 46, 5 + i * 4, 161, i ? accent : lamp, 2);
        line(c, 205 - i * 4, 46, 205 - i * 4, 161, i ? accent : lamp, 2);
      }
    } else {
      box(c, 1, 1, 208, 208, lido ? 44 : 20, '#0c1116', '#4b5155', 2);
      box(c, 7, 7, 196, 196, lido ? 38 : 14, panel, '#141719', 4);
    }
    box(c, 20, 33, 170, 144, lido ? 34 : 5, shade(c, 33, 144, '#454a50', '#15181d', '#302e32'), '#040708', 4);
    if (!gearFace) weave(c, 22, 35, 166, 140);
    for (const x of [25, 185]) for (const y of [22, 188]) screw(c, x, y);
    box(c, 48, 10, 114, 20, 5, '#141922', '#929899');
    text(c, manual ? count + ' · MANUAL' : 'AUTOMATIK', 105, 21, 13, lamp);
    c.save(); c.translate(105, 105);
    if (manual) {
      // Draw the outer machined edges first so adjoining cuts are seamless.
      c.lineCap = 'round';
      for (const [width, color] of [[22, '#9ba0a2'], [18, '#15181b'], [13, '#030508']]) {
        line(c, -46, 0, 46, 0, color, width);
        for (const [x, y] of Object.values(car.positions)) line(c, x, 0, x, y, color, width);
      }
      for (const [gear, [x, y]] of Object.entries(car.positions)) {
        if (gear !== '0') text(c, gear === '-1' ? 'R' : gear, x, y < 0 ? -54 : 55, 19, gear === '-1' ? '#fe8d6a' : white);
      }
    } else {
      box(c, -21, -54, 42, 108, 13, dark, '#9b9e9c', 3);
      for (let i = -4; i <= 4; i++) line(c, -17, i * 10, 17, i * 10, '#222832', 3);
      for (let i = 0; i < 3; i++) text(c, ['R', 'N', 'D'][i], -54, (i - 1) * 41, 22);
      box(c, 35, -51, 35, 102, 4, '#091015', '#676e70', 2);
      for (let i = 0; i < count; i++) box(c, 43, 31 - i * 14, 19, 8, 1, '#444a51');
    }
    c.restore();
    box(c, 63, 180, 84, 23, 3, dark, '#cccfd1');
    text(c, manual ? 'M' : 'A', 84, 193, 13, '#c3c6c6');
    line(c, 100, 185, 100, 198, accent, 1);
  }
  function lever(c, car) {
    const { model, knob, label, gear, manual, pulse, accent } = car;
    const tint = inks[model];
    text(c, label, 121, 193, 23, pulse > .3 ? white : tint);
    c.save(); c.translate(105, 105);
    if (!manual) {
      for (let i = 0; i < gear; ++i) box(c, 43 - pulse * 4, 31 - i * 14, 19 + 8 * pulse, 8, 1,
        i + 1 === gear && pulse > .3 ? white : tint);
      circle(c, -71, Math.sign(gear) * 41, 4, tint);
    }
    c.translate(knob[0], knob[1]);
    circle(c, 0, 0, 11, '#0a0b0d', '#868889', 2);
    box(c, -6, -21, 12, 24, 4, gradient(c, -6, 0, 6, 0, '#39434b', '#f7fbef', '#585756'));
    c.translate(0, -16);
    if (!manual || model === 'rally' || model === 'turbo') {
      const w = manual ? 28 : 57;
      box(c, -w / 2, -12, w, 34, 8, metal(c, -14, 34), '#000', 3);
      box(c, 3 - w / 2, -10, w - 6, 7, 3, accent);
      line(c, 6 - w / 2, 9, w / 2 - 6, 9, '#0b1014', 1.8);
    } else {
      const wood = model === 'roadster';
      const colors = wood ? ['#ffcc7b', '#803816', '#3c1604'] :
        model === 'muscle' ? ['#fff8df', '#c4b695', '#5a4d3e'] : ['#a4abb3', '#3e4348', '#0b1115'];
      circle(c, 0, 0, 18, shade(c, -18, 36, ...colors), dark, 2);
      line(c, -8, -9, 8, -9, '#ffffff94', 2);
      circle(c, 0, 0, 9, '#00000066', '#e0cfb966');
    }
    c.restore();
  }

  function moveLever(car, now) {
    const alpha = clamp((now - car.changed) / .32);
    let remaining = car.travel * alpha * alpha * (3 - 2 * alpha);
    let [x, y] = car.path[0];
    for (let i = 1; i < car.path.length; i++) {
      const [u, v] = car.path[i], length = Math.abs(u - x) + Math.abs(v - y);
      if (remaining < length) {
        x += (u - x) * remaining / length;
        y += (v - y) * remaining / length;
        break;
      }
      remaining -= length; x = u; y = v;
    }
    car.knob = [x, y];
    if (alpha >= 1) car.path = null;
  }

  function dial(c, x, y, color, index) {
    circle(c, x, y, 23, '#0f1215', '#44484b', 1.5);
    c.save(); c.translate(x, y); c.rotate(-2.2);
    for (let i = 0; i <= 10; ++i) {
      line(c, 0, -17, 0, -22, i === index ? color : '#e5e6db', 2);
      c.rotate(.44);
    }
    c.rotate((index - 11) * .44);
    circle(c, 0, 0, 14, color, dark, 2);
    box(c, -5, -12, 10, 23, 3, '#22282f');
    line(c, 0, -11, 0, -3, white, 2);
    c.restore();
  }

  // The open F6 carries its display in the wheel. The P1 has a separate
  // fixed race computer above a lower, cut-away butterfly yoke.
  function raceWheel(c, car) {
    const f6 = car.model === 'formula', accent = car.accent;
    const h = f6 ? 105 : 79;
    for (const sign of [-1, 1]) {
      c.save(); c.scale(sign, 1);
      const grip = f6 ? [-245, -99, -193, -72, -187, 80, -219, 100, -250, 84, -259, -51] :
        [-261, -71, -214, -73, -193, -16, -174, 76, -214, 78, -252, 29];
      polygon(c, grip, gradient(c, -255, 0, -189, 0, '#13171a', '#5a5e60', '#171d22'), dark, 4);
      line(c, -231, -55, f6 ? -224 : -207, 53, '#ffffff40', 3);
      c.setLineDash([6, 4]); line(c, -242, -55, f6 ? -235 : -218, 53, accent, 1.5);
      c.restore();
    }
    const panel = f6 ? [-214, -69, -125, -103, 125, -103, 214, -69, 197, 67, 87, h, -89, h, -198, 67] :
      [-220, -49, -166, -59, -105, -9, 105, -9, 166, -59, 220, -49, 194, 66, 88, h, -88, h, -194, 66];
    c.save();
    polygon(c, panel, shade(c, -h, h * 2, '#4d5356', '#1d2226', '#080a0f'), '#04070b', 6);
    c.clip(); weave(c, -220, -105, 440, 210);
    c.restore();
    if (f6) {
      box(c, -116, -72, 232, 123, 10, '#040608', '#4b5357', 3);
      box(c, -109, -66, 218, 110, 5, '#0a181e', '#151d25', 2);
      line(c, 21, -64, 21, 42, '#687475', 2);
      line(c, -109, 1, 21, 1, '#687475', 2);
      text(c, 'KM/H', -43, -9, 11, '#b8ccce');
      text(c, 'RPM', -82, 22, 10, '#67eded');
      text(c, car.manual ? 'SEQ' : 'AUTO', 65, 30, 11, accent);
      text(c, car.name, 0, 75, 20, white, 'italic bold');
    } else {
      text(c, car.name, 0, 20, 32, accent, 'italic bold');
    }
    for (const sign of [-1, 1]) {
      const row = f6 ? -43 : -20;
      switchCap(c, sign * 180, row, 12, sign < 0 ? '#e43231' : '#189956');
      switchCap(c, sign * 144, row + 29, 11, sign < 0 ? '#2e74dc' : '#e8a128');
      if (f6) switchCap(c, sign * 181, row + 42, 10, '#eeeeec');
      dial(c, sign * 150, f6 ? 40 : 52, sign < 0 ? '#3d92ec' : accent, sign < 0 ? 6 : 3);
      screw(c, sign * 91, f6 ? 68 : 25);
      text(c, sign < 0 ? 'RAD' : 'PIT', sign * 180, row - 23, 10);
    }
  }

  function raceDisplay(c, car) {
    const f6 = car.model === 'formula', { gear, label, speed, rpm, limit, pulse, accent } = car;
    const ink = pulse > .33 ? white : accent;
    if (f6) {
      lampStrip(c, -106, -91, 214, 15, (rpm / limit - .46) * 2, 11);
      text(c, speed, -44, -39, 49, white);
      text(c, label, 66, -22, 81, ink);
      text(c, rpm, -22, 22, 23, '#68f3de');
    } else {
      lampStrip(c, -182, 33, 368, 20, (rpm / limit - .43) * 1.85, 10);
      text(c, speed, -106, 85, 63, white, 'italic bold');
      text(c, 'KM/H', -103, 124, 13, '#d7e5ef');
      box(c, -39, 53, 78, 89, 7, pulse > .33 ? '#fe5233' : '#e23120');
      text(c, label, 0, 99, 80, white);
      text(c, rpm, 117, 84, 36, white);
      text(c, 'RPM', 117, 117, 14, '#d7e5ef');
      text(c, car.manual ? 'SEQ' : 'AUTO', -215, 91, 14, ink);
      for (let i = 1; i <= 6; ++i) box(c, 192, 46 + (6 - i) * 13, 30, 8, 1, i <= gear ? ink : '#413b40');
    }
  }

  function prototype(c, w) {
    c.save(); c.translate(w * .5, 0);
    polygon(c, [-w / 2, 65, -298, 104, 0, 83, 298, 104, w / 2, 65, w / 2, 260, -w / 2, 260],
      shade(c, 65, 115, '#44454b', '#151921', '#06070b'), dark, 4);
    for (const side of [-1, 1]) {
      line(c, side * 276, 179, side * w * .5, 234, '#c82d26', 5);
    }
    polygon(c, [-337, 203, -255, 32, -142, 17, 142, 17, 255, 32, 337, 203],
      metal(c, 17, 111), '#0c1016', 5);
    polygon(c, [-274, 164, -223, 25, 223, 25, 274, 164], '#0a1019', '#1b1e28', 5);
    for (const x of [-239, 239]) screw(c, x, 146);
    c.restore();
  }

  function paddles(c, car) {
    for (const sign of [-1, 1]) {
      const pulse = car.paddle === sign ? car.pulse : 0;
      const x = sign * 267;
      const y = car.model === 'formula' ? -44 : -28;
      box(c, x - 24, y - 34 + pulse * 17, 48, 96, 12,
        pulse > .2 ? car.accent : metal(c, y - 34, 96), '#11151a', 3);
      text(c, sign > 0 ? '+' : '−', x + sign * 5, y - 2 + pulse * 17, 26, pulse > .2 ? dark : white);
    }
  }

  function raster(w, h, resolution, draw) {
    const canvas = document.createElement('canvas');
    const scale = Math.min(4096 / w, 4096 / h, Math.max(.45, resolution));
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    const c = canvas.getContext('2d');
    c.scale(canvas.width / w, canvas.height / h);
    draw(c);
    return canvas;
  }

  class StuntExCockpit {
    constructor() {
      this.changed = -Infinity;
      this.shifting = false;
    }

    configure(model, manual, count) {
      this.clearCache();
      this.model = model;
      this.manual = manual;
      this.count = count;
      this.limit = this.car.spec?.maxRpm || 7250;
      const info = root.StuntExCars?.find(v => v.id === model);
      this.accent = info?.accent || inks[model];
      this.name = (info?.name || model).toUpperCase();
      this.sequential = count === 6 || Boolean(info?.sequential);
      this.positions = this.sequential ? null : gates(count);
      this.gear = null;
    }

    update(car, seconds = performance.now() / 1000, steering = car.steer) {
      this.car = car;
      const count = Math.max(4, Math.min(6, Math.round(car.spec?.numGears || 5)));
      const model = car.modelId || (count === 6 ? 'formula' : count === 4 ? 'sprint' : 'apex');
      const manual = Boolean(car.manual);
      if (model !== this.model || manual !== this.manual || count !== this.count) {
        this.configure(model, manual, count);
      }
      const gear = car.gear >= -1 && car.gear <= count ? car.gear : 0;
      if (seconds < this.lastTick) this.gear = null;
      this.lastTick = seconds;
      if (this.gear !== gear) {
        this.changed = this.gear === null ? -Infinity : seconds;
        this.paddle = this.gear === null ? 0 : Math.sign(gear - this.gear);
        this.label = gear < 0 ? 'R' : gear === 0 ? 'N' : gear;
        if (!this.sequential) {
          const next = manual ? this.positions[gear] : [0, Math.sign(gear) * 41];
          if (this.gear === null) {
            this.knob = next;
            this.path = null;
          } else if (manual || Math.sign(gear) !== Math.sign(this.gear)) {
            const [x, y] = this.knob;
            this.path = manual ? [this.knob, [x, 0], [next[0], 0], next] : [this.knob, next];
            this.travel = manual ? Math.abs(y) + Math.abs(x - next[0]) + Math.abs(next[1]) : Math.abs(y - next[1]);
          }
        }
        this.gear = gear;
      }
      if (this.path) moveLever(this, seconds);
      this.shifting = seconds - this.changed < 1.4;
      this.pulse = clamp(1 - (seconds - this.changed) / .36);
      this.speed = Math.round(Math.abs(car.kmh || 0));
      this.rpm = Math.round(Math.max(0, car.rpm || 0) / 25) * 25;
      this.rotation = Math.atan((steering || 0) * 4.5) * (this.sequential ? .14 : model === 'rally' ? .32 : .42);
    }

    get frameKey() {
      if (this.path || this.pulse) return null;
      return [this.model, this.manual, this.gear, this.speed, this.rpm, this.rotation.toFixed(4)].join('/');
    }

    clearCache() {
      if (!this.layers) return;
      for (const canvas of Object.values(this.layers)) canvas.width = canvas.height = 1;
      this.layers = null;
    }

    prepare(w, resolution) {
      if (this.layers && this.width === w && this.resolution === resolution) return;
      this.clearCache();
      this.width = w;
      this.resolution = resolution;
      this.layers = {};
      if (this.model === 'prototype') this.layers.fascia = raster(w, 260, resolution, c => prototype(c, w));
      if (this.sequential) {
        this.layers.wheel = raster(540, 224, resolution, c => {
          c.translate(270, 112);
          raceWheel(c, this);
        });
      } else this.layers.plate = raster(210, 210, resolution, c => plate(c, this));
    }

    drawRaceWheel(c, w) {
      c.translate(w / 2, 0);
      if (this.model === 'prototype') {
        raceDisplay(c, this);
        c.translate(0, 217);
      } else {
        polygon(c, [-46, 224, 46, 224, 69, 260, -69, 260],
          gradient(c, -48, 0, 48, 0, dark, '#4e545e', '#15181b', '#080a0c'), dark, 3);
        c.translate(0, 146);
      }
      c.rotate(this.rotation);
      paddles(c, this);
      c.drawImage(this.layers.wheel, -270, -112, 540, 224);
      if (this.model === 'formula') raceDisplay(c, this);
    }

    // The external view uses the same mechanism, clock and position. Fitting
    // it into a separate rectangle keeps the shift animation undistorted.
    drawShift(c, rect, dpr = 1) {
      if (!this.car || !rect.w || !rect.h) return;
      const w = this.sequential ? 600 : 210, h = this.sequential ? 260 : 210;
      const scale = Math.min(rect.w / w, rect.h / h);
      this.prepare(744, scale * dpr);
      c.save();
      c.translate(rect.x + (rect.w - w * scale) / 2, rect.y + (rect.h - h * scale) / 2);
      c.scale(scale, scale);
      c.beginPath(); c.rect(0, 0, w, h); c.clip();
      if (this.sequential) {
        if (this.model === 'prototype') c.drawImage(this.layers.fascia, (w - this.width) / 2, 0, this.width, 260);
        this.drawRaceWheel(c, w);
      } else {
        c.drawImage(this.layers.plate, 0, 0, w, h);
        lever(c, this);
      }
      c.restore();
    }

    makeMirror() {
      const target = new THREE.WebGLRenderTarget(384, 96);
      target.texture.repeat.x = -1;
      target.texture.offset.x = 1;
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({
        map: target.texture, depthTest: false, depthWrite: false, toneMapped: false
      }));
      const overlay = new THREE.Scene();
      overlay.add(glass);
      const lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
      lens.position.z = 1;
      this.mirror = {
        target, glass, overlay, lens, rear: new THREE.PerspectiveCamera(26, 4, .1, 6000),
        lastUpdate: -Infinity, size: new THREE.Vector2(), viewport: new THREE.Vector4(), previous: new THREE.Vector4()
      };
    }

    drawMirror(renderer, scene, camera, now, rect) {
      if (!this.car || !rect?.w || !rect.h) return;
      if (!this.mirror) this.makeMirror();
      const m = this.mirror;
      renderer.getSize(m.size);
      m.viewport.set(rect.x, m.size.y - rect.y - rect.h, rect.w, rect.h);
      const shadows = renderer.shadowMap.autoUpdate;
      const clear = renderer.autoClear;
      renderer.getViewport(m.previous);
      try {
        // Keep the main view at full frame rate. Reuse its shadow maps and
        // cache the small reflected view on the GPU between updates.
        renderer.shadowMap.autoUpdate = false;
        if (now - m.lastUpdate >= 80) {
          // Both the offset and the tilt are relative to the chassis, even
          // when the car is pointing straight up or hanging upside down.
          const [x, y, z] = this.car.local([0, -.06, 1]);
          const p = m.rear.position.copy(camera.position).addScaledVector(camera.up, .08);
          m.rear.up.copy(camera.up);
          m.rear.lookAt(p.x + x, p.y + y, p.z + z);
          renderer.setRenderTarget(m.target);
          renderer.render(scene, m.rear);
          renderer.setRenderTarget(null);
          m.lastUpdate = now;
        }
        renderer.autoClear = false;
        renderer.setViewport(m.viewport);
        renderer.render(m.overlay, m.lens);
      } finally {
        if (renderer.getRenderTarget() === m.target) renderer.setRenderTarget(null);
        renderer.shadowMap.autoUpdate = shadows;
        renderer.autoClear = clear;
        renderer.setViewport(m.previous);
      }
    }

    destroy() {
      this.clearCache();
      if (this.mirror) {
        this.mirror.glass.geometry.dispose();
        this.mirror.glass.material.dispose();
        this.mirror.target.dispose();
        this.mirror = null;
      }
    }
  }

  root.StuntExCockpit = StuntExCockpit;
})(window);
