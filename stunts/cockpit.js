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
  function gauge(c, { model, limit }, rev) {
    const classic = model === 'roadster', v8 = model === 'muscle';
    const sprint = model === 'sprint', nord = model === 'rally';
    const marks = classic ? '#16362c' : nord ? '#111318' : sprint ? '#8effce' : '#fff1d2';
    const warning = classic || nord ? '#b21813' : '#ff5738';
    const paper = classic ? ['#bc9c69', '#fff1c8', '#f8e6bf'] :
      nord ? ['#b2b5b4', '#fafdfb', '#edece5'] : sprint ? ['#041216', '#0a2423', '#102f2d'] :
        v8 ? ['#160f0c', '#362718', '#130e0a'] : ['#060609', '#201d1e', '#151519'];
    const count = rev ? Math.ceil(limit / 1000) : 8;
    const red = rev ? .88 * limit / (count * 1000) : 1;
    const unit = rev ? '×1000' : 'KM/H';
    function arc(radius, from, to, ink, width) {
      c.beginPath();
      c.arc(128, 128, radius, angle(from) - Math.PI / 2, angle(to) - Math.PI / 2);
      paint(c, null, ink, width);
    }

    circle(c, 128, 128, 129, shade(c, 0, 256, ...paper));
    // The bowl is darker under the upper lip. Bake its shadow and the
    // curved reflection into the print once, below the moving pointer.
    const recess = c.createRadialGradient(128, 139, 56, 128, 134, 132);
    recess.addColorStop(0, '#07060900');
    recess.addColorStop(.72, '#0706090c');
    recess.addColorStop(1, '#040509b8');
    circle(c, 128, 128, 128, recess);
    if (classic) {
      circle(c, 128, 128, 121, null, marks, 3);
      circle(c, 128, 128, 98, null, marks, 1.5);
      circle(c, 128, 128, 44, '#eacc90', '#b59158', 2);
      circle(c, 128, 128, 38, '#fbe8bf', '#87613e');
    } else if (v8) {
      circle(c, 128, 128, 120, null, '#d1964c', 3);
      circle(c, 128, 128, 53, chrome(c, 75, 106), dark, 2);
      circle(c, 128, 128, 47, '#231a14', '#7b6e61', 3);
      arc(96, 0, 1, '#f3a955', 2);
    } else if (sprint) {
      arc(114, 0, red, '#1f6250', 18);
      arc(94, 0, red, marks, 2);
    } else if (nord) {
      arc(116, 0, 1, '#23262b', 8);
      if (rev) arc(107, red - .17, red, '#ffcb00', 24);
      screw(c, 96, 128); screw(c, 160, 128);
    } else {
      arc(117, 0, red, '#ff8431', 4);
      arc(92, 0, red, '#976a43', 2);
      circle(c, 128, 128, 51, '#0f0f12', '#444041', 2);
    }
    if (rev) arc(109, red, 1, classic ? '#ae382a' : '#d81f18', classic ? 7 : 22);

    // All five dial styles have the same physical stop positions. Sparse
    // lettering keeps the compact RS tachometer readable at phone scale.
    const steps = sprint ? 2 : 5;
    for (let i = 0; i <= count * steps; ++i) {
      const t = i / (count * steps), major = i % steps === 0;
      const u = Math.sin(angle(t)), v = -Math.cos(angle(t));
      const inner = major ? 97 : sprint ? 109 : 108;
      const tick = rev && t >= red && !classic ? white : marks;
      line(c, 128 + u * inner, 128 + v * inner, 128 + u * 117, 128 + v * 117,
        tick, major ? (sprint ? 9 : nord ? 7 : 5) : classic ? 2 : 2.6);
      if (!major || (sprint && i % 4 && t < 1)) continue;
      const size = rev ? (sprint ? 32 : nord ? 32 : 29) : 21;
      text(c, i / steps * (rev ? 1 : 40), 128 + u * 74, 129 + v * 74,
        size, rev && t >= red ? warning : marks, nord ? 'italic bold' : 'bold',
        classic ? 'Times New Roman, serif' : sprint ? 'monospace' : 'Arial');
    }

    c.beginPath();
    c.arc(128, 128, 124, Math.PI * 1.085, Math.PI * 1.915);
    c.quadraticCurveTo(133, 158, 8, 95);
    paint(c, shade(c, 1, 120, '#daeeff44', '#e4f0ff08', '#d2eaff1b'));
    arc(123, .13, .46, '#ffffff57', 2);

    if (classic) {
      text(c, rev ? 'RPM × 1000' : 'km/h', 128, 199, 15, marks, 'italic bold', 'Times New Roman, serif');
      line(c, 107, 214, 149, 214, '#976632', 2);
      circle(c, 128, 214, 4, '#a67636');
    } else if (v8) {
      for (const side of [-1, 1]) for (let i = 0; i < 3; i++)
        line(c, 128 + side * 22, 194 + i * 6, 128 + side * (45 - i * 5), 194 + i * 6, '#ffbc68', 3);
      text(c, 'V8', 128, 200, 22, marks, 'italic bold');
      text(c, unit, 128, 225, 16, '#ffb354');
    } else if (sprint) {
      box(c, 83, 191, 90, 34, 3, '#173f35', '#67d79f', 2);
      text(c, unit, 128, 209, 21, marks, 'bold', 'monospace');
    } else if (nord) {
      box(c, 82, 186, 92, 28, 0, '#ffca16');
      text(c, unit, 128, 202, 20, dark, 'italic bold');
      text(c, 'NORD', 128, 229, 15, dark, 'italic 900');
    } else {
      text(c, unit, 128, 166, 15, '#ffb759');
      for (let i = 0; i < 3; i++) {
        const x = 106 + i * 17;
        polygon(c, [x, 192, x + 12, 192, x + 6, 207, x - 6, 207], ['#ffe2a8', '#ff9123', '#ef4025'][i]);
      }
    }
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
  // Scale just the type to compensate for the different physical widths
  // of the screens. Leave the numerals as numbers, including forward gears.
  function digits(c, value, x, y, size, stretch, ink, weight = 'bold', face = 'Arial') {
    c.save(); c.translate(x, y); c.scale(stretch, 1);
    text(c, value, 0, 0, size, ink, weight, face);
    c.restore();
  }

  function readout(c, { model, speed, rpm, limit, label, manual, pulse, upshift }) {
    const shifting = pulse > .28, rev = clamp(rpm / limit);
    const mode = manual ? 'M' : 'A';
    const lamp = inks[model];
    if (model === 'roadster') {
      // Recessed ivory speed counter and a separate brass selector jewel.
      const green = '#12372c', cream = '#fff1cb';
      box(c, 0, 0, 320, 176, 0, shade(c, 0, 176, '#674124', '#bb8551', '#764425'));
      box(c, 5, 6, 310, 164, 23, green, '#ebcc8d', 4);
      box(c, 13, 17, 194, 110, 9, shade(c, 17, 110, '#c6a567', cream, '#e1c593'), '#050d0c', 5);
      digits(c, speed, 110, 77, 116, .92, green, 'bold', 'Times New Roman, serif');
      text(c, 'km/h', 110, 147, 27, cream, 'italic bold', 'Times New Roman, serif');
      for (const x of [38, 158]) line(c, x, 146, x + 24, 146, '#e2b875', 2);
      circle(c, 260, 74, 46, upshift ? '#da3117' : shifting ? '#a92f19' : '#0a221b', '#eac587', 4);
      digits(c, label, 260, 78, 92, .91, cream, 'bold', 'Times New Roman, serif');
      if (upshift) arrow(c, 260, 145, cream);
      else text(c, mode, 260, 146, 24, cream, 'bold', 'Times New Roman, serif');
      return;
    }
    if (model === 'muscle') {
      // The strip gauge travels left to right, on the same 0–320 km/h
      // scale as the round speedometers. The lit blade is driven by speed.
      const amber = '#ffd08a', tip = 22 + 276 * clamp(speed / 320);
      box(c, 0, 0, 320, 176, 0, shade(c, 0, 176, '#241308', '#492816', '#120d09'));
      box(c, 7, 7, 306, 60, 6, '#210f08', '#cc8747', 2);
      for (let i = 0; i <= 32; ++i) {
        const x = 22 + 276 * i / 32;
        line(c, x, 60, x, i % 4 ? 50 : 34, i >= 28 ? '#ff7950' : amber, i % 4 ? 1 : 2);
        if (i % 4 === 0) digits(c, i * 10, x, 23, 21, .66, amber);
      }
      polygon(c, [tip - 6, 67, tip, 32, tip + 6, 67], '#ff4725', '#ffbc68');
      box(c, 11, 76, 182, 94, 9, '#1a0e07', '#704828', 2);
      digits(c, speed, 101, 129, 117, .75, amber);
      digits(c, 'KM/H', 221, 110, 26, .63, amber);
      if (upshift) arrow(c, 221, 145, '#ff6436');
      else digits(c, mode, 221, 144, 25, .79, amber);
      box(c, 250, 76, 62, 94, 9, upshift ? '#c12f12' : shifting ? '#e45126' : '#f6bc72', '#ffefc1', 2);
      digits(c, label, 281, 129, 108, .66, upshift ? white : '#281207');
      return;
    }
    if (model === 'sprint') {
      // Twin green phosphor windows, with a row of rectangular shift lamps.
      const off = '#183e32', mint = '#a1ffca';
      box(c, 0, 0, 320, 176, 0, '#020e0e');
      box(c, 5, 5, 209, 137, 1, '#061e19', off, 3);
      box(c, 222, 5, 92, 137, 1, upshift ? '#ac2813' : shifting ? '#256349' : '#05251c', '#43be89', 3);
      digits(c, speed, 110, 64, 124, .87, mint, 'bold', 'monospace');
      digits(c, label, 268, 64, 124, .91, mint, 'bold', 'monospace');
      for (let y = 16; y < 111; y += 6) line(c, 9, y, 309, y, '#00170942', 1);
      text(c, 'KM/H', 110, 122, 23, lamp, 'bold', 'monospace');
      if (upshift) arrow(c, 268, 120, white);
      else text(c, manual ? 'MAN' : 'AUTO', 268, 122, 21, lamp, 'bold', 'monospace');
      for (let i = 0; i < 12; ++i) {
        const ink = i >= 10 ? '#ff763d' : i >= 8 ? '#ffe678' : lamp;
        box(c, 6 + 26 * i, 150, 21, 21, 0, i < (rev - .25) * 16 ? ink : off);
      }
      return;
    }
    if (model === 'rally') {
      // High contrast rally LCD with the gear in the left-hand field.
      const black = '#10181b', glass = '#e3eccf', yellow = '#ffd32d';
      box(c, 0, 0, 320, 176, 0, shade(c, 0, 176, '#a7b49b', glass, '#bccab4'));
      polygon(c, [0, 0, 112, 0, 94, 176, 0, 176], upshift ? '#ca2c18' : black);
      polygon(c, [0, 0, 112, 0, 109, 29, 0, 29], shifting ? '#ff6530' : yellow);
      if (upshift) arrow(c, 54, 15, black);
      else text(c, manual ? 'MAN' : 'AUTO', 54, 16, 21, black, 'italic 900');
      digits(c, label, 50, 108, 143, .72, shifting ? yellow : white, '900');
      digits(c, speed, 211, 91, 128, .776, black, '900');
      box(c, 100, 145, 220, 32, 0, black);
      text(c, 'RALLYE', 158, 162, 22, yellow, 'italic 900');
      text(c, 'KM/H', 269, 162, 22, white);
      lampStrip(c, 122, 7, 194, 12, (rev - .25) * 16 / 12, 16);
      return;
    }
    if (model === 'turbo') {
      // Vela's rising, segmented tachometer spans both numeric fields.
      const violet = '#c09aff';
      box(c, 0, 0, 320, 176, 0, shade(c, 0, 176, '#081020', '#181737', '#060b19'));
      for (let i = 0; i < 32; ++i) {
        const x = 6 + 9.7 * i, height = 10 + Math.round(32 * Math.sqrt(i / 31));
        const hue = i >= 28 ? '#ff5273' : i > 18 ? violet : lamp;
        polygon(c, [x, 50, x + 3, 50 - height, x + 10, 50 - height, x + 7, 50],
          i < rev * 32 ? hue : hue + '35');
      }
      text(c, 'RPM', 28, 12, 15, lamp, 'italic bold');
      line(c, 5, 56, 315, 56, '#527499', 2);
      polygon(c, [230, 64, 314, 64, 295, 167, 211, 167], upshift ? '#e32149' : shifting ? '#a22460' : '#332356', violet, 3);
      digits(c, speed, 94, 122, 124, .695, lamp, 'italic 900');
      digits(c, label, 261, 120, 110, .74, white, 'italic 900');
      for (let y = 73; y < 163; y += 6) line(c, 8, y, 180, y, '#15204045', 1);
      digits(c, 'KM/H', 194, 149, 18, .7, lamp, 'italic bold');
      if (upshift) arrow(c, 201, 84, '#ff5f79');
      else digits(c, mode, 204, 84, 25, .8, violet, 'italic bold');
      return;
    }

    // Apex GT keeps the tachometer separate from the speed and gear.
    box(c, 0, 0, 320, 176, 0, '#0f0c0c');
    for (let i = 0; i < 6; ++i) {
      const hue = i < 4 ? '#ffaf45' : '#ff4121';
      circle(c, 25 + 34 * i, 20, 10, i < (rev - .25) * 8 ? hue : '#502516', '#77472e', 2);
    }
    digits(c, speed, 110, 93, 120, .97, '#fff3d7', 'italic bold');
    text(c, 'KM/H', 110, 153, 25, lamp, 'italic bold');
    box(c, 220, 7, 93, 161, 17, upshift ? '#e53112' : shifting ? '#ff6032' : '#ffaa46');
    digits(c, label, 266, 76, 117, .88, upshift ? white : '#190d05');
    box(c, 226, 126, 81, 35, 10, '#241007');
    if (upshift) arrow(c, 266, 144, white);
    else text(c, mode, 266, 145, 25, lamp);
  }

  function arrow(c, x, y, ink) {
    polygon(c, [x - 19, y + 10, x, y - 11, x + 19, y + 10, x + 8, y + 10,
      x, y + 1, x - 8, y + 10], ink);
  }

  // Only the printed surfaces of the 3D dials, displays and trim are
  // textures. The needles, rims, bezels and switches have their own depth.
  function face(kind, c, car) {
    const { model } = car, lamp = inks[model];
    switch (kind) {
      case 'speed':
      case 'rpm': gauge(c, car, kind === 'rpm'); return;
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
    readout(c, car);
  }
  root.StuntExInstrumentFace = face;
  root.StuntExDialAngle = angle;

  // Conventional selector geometry. N is the middle of the cross channel.
  function gates(count) {
    const slots = { '-1': [46, 31], 0: [0, 0] };
    for (let i = 1; i <= count; i++) slots[i] = [46 * (Math.floor((i - 1) / 2) - 1), i % 2 ? -31 : 31];
    return slots;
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

  class StuntExCockpit {
    constructor() {
      this.changed = -Infinity;
      this.shifting = false;
    }

    configure(model, manual, count) {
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
      // Match the gearbox's own shift point, before display rounding.
      this.upshift = manual && gear > 0 && gear < count && car.rpm >= car.spec?.upshiftRpm;
      // Show small steering corrections at speed. Compress the last part of
      // the rack's travel to keep the dials and paddle displays in view.
      this.rotation = Math.atan((steering || 0) * 15) * (this.sequential ? .14 : model === 'rally' ? .28 : .35);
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
