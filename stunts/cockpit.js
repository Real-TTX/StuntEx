'use strict';

// Screen-space instruments for the WebGL HUD. All artwork is original canvas
// geometry. Fixed panels, steering wheels and gear plates are rasterised once
// at display resolution. Only live instruments and transforms change in motion.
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
  function gauge(c, scale, x, y, r, unit, step, count, light, tint, limit = Infinity) {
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
    scale.push({ x, y, r, unit, max: step * count });
  }
  function needle(c, { x, y, r }, value) {
    c.save(); c.translate(x, y); c.rotate(angle(value));
    polygon(c, [-2, 15, -1.2, 11 - r, 1.2, 11 - r, 3, 15], '#ff4725', '#951e0a');
    line(c, -1, 0, -1, 15 - r, '#ffb577', 1.3);
    circle(c, 0, 0, r * .116, '#181b21', '#989994', 1.8);
    c.restore();
  }

  // Art for the switch banks, intake vanes and satin/wood fascia.
  function vent(c, x, y, round, accent) {
    c.save(); c.translate(x, y);
    if (round) {
      circle(c, 0, 0, 52, chrome(c, -52, 104), '#101212', 3);
      circle(c, 0, 0, 45, dark, accent, 1.5);
    } else box(c, -74, -41, 148, 82, 6, '#050709', '#596268', 2);
    const outer = round ? 4 : 3;
    for (let i = -outer; i <= outer; i++) {
      const span = round ? Math.sqrt(41 ** 2 - (i * 9.5) ** 2) : 69;
      box(c, -span, i * 9.5 - 2, span * 2, 5, 1, metal(c, i * 9.5 - 2, 5));
    }
    box(c, -12, -6, 24, 11, 3, chrome(c, -6, 11), dark);
    line(c, -9, -1, 9, -1, dark, 2);
    c.restore();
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

  function fascia(c, w, x, car) {
    const { model, accent, name } = car, lamp = inks[model];
    const lido = model === 'roadster', muscle = model === 'muscle';
    const turbo = model === 'turbo', rally = model === 'rally', classic = lido || muscle;
    const body = lido ? ['#ca9564', '#69452d', '#422a20'] :
      rally ? ['#536575', '#2a3542', '#121820'] : ['#5b6065', '#282c32', '#111419'];
    const curve = turbo ? 0 : 20;
    c.beginPath(); c.moveTo(-2, 44);
    c.quadraticCurveTo(w * .25, 44 + curve, w * .5, 44 + curve);
    c.quadraticCurveTo(w * .75, 44 + curve, w + 2, 44);
    c.lineTo(w + 2, 260); c.lineTo(-2, 260); c.closePath();
    paint(c, shade(c, 43, 35, '#6d7579', '#252a2f', '#0c1115'), '#090a0d', 3);
    box(c, 0, 80, w, 185, 0, shade(c, 80, 175, ...body));
    grain(c, 0, 80, w, 185);
    line(c, 0, 84, w, 84, '#dadfdf60', 1.5);
    if (rally) {
      box(c, 0, 111, w, 126, 0, shade(c, 111, 130, '#333e46', '#59666d', '#212932'), dark, 3);
      for (let i = 30; i < w; i += 128) for (const y of [122, 224]) screw(c, i, y, 5);
      for (const side of [-1, 1]) {
        const a = side < 0 ? 0 : w;
        line(c, a, 39, a - side * 111, 282, '#132438', 46);
        line(c, a, 39, a - side * 111, 282, '#1972cd', 40);
        line(c, a - 5, 39, a - side * 111 - 5, 282, '#89cafa', 5);
      }
    } else {
      const y = classic ? 130 : 133;
      const trim = lido ? chrome(c, y, 102) : muscle ?
        shade(c, y, 102, '#3a1911', '#834428', '#51200f') : metal(c, y, 102);
      box(c, 0, y, w, 102, 0, trim, dark, 6);
      if (muscle) grain(c, 0, y, w, 102, true);
      if (lido) for (let i = 0; i < 102; i += 2) line(c, 0, y + i, w, y + i, '#ffffff21');
      if (!classic && model !== 'sprint') weave(c, 0, y, w, 102);
      line(c, 0, y + 1, w, y + 1, classic ? '#e0ded1' : accent, 3);
      line(c, 0, y + 101, w, y + 101, '#ffffff64', 1.5);
      if (turbo) {
        for (let i = 0; i < 7; ++i) line(c, 0, 88 + i * 6, w, 88 + i * 6, '#0a0c12', 3);
        for (let i = 0; i < 4; ++i) line(c, 0, 217 + i * 4, w, 217 + i * 4, '#a676e6', 1.5);
      } else {
        c.setLineDash([6, 4]);
        for (const yy of [114, 118]) line(c, 0, yy, w, yy, lido ? '#e9bf88' : '#9a989160', 1.4);
        c.setLineDash([]);
      }
    }
    const round = classic || model === 'sprint';
    if (x > 405) vent(c, x - 348, 171, round, accent);
    if (x > (rally ? 732 : 633)) lighting(c, x - 612, 145, car);
    const space = w - x;
    car.tripX = null;
    if (space > 718 && (turbo || rally)) {
      car.tripX = x + 478;
      c.save(); c.translate(car.tripX, 118); trip(c, car, false); c.restore();
    } else if (space > 718 && (muscle || model === 'sprint')) {
      radio(c, x + 481, 137, muscle);
    } else if (space > 691) buttons(c, x + 483, 145, model);
    if (space > (rally ? 1010 : 943)) vent(c, w - (rally ? 211 : 136), 171, round, accent);
    if (space > (rally ? 1300 : 1165)) speaker(c, x + (space + 490) * .5, 179, car);
  }

  function lighting(c, x, y, car) {
    c.save(); c.translate(x, y);
    const vintage = car.model === 'muscle' || car.model === 'roadster';
    box(c, 0, 0, 180, 77, 9, vintage ? chrome(c, 0, 77) : '#191e24', '#101319', 3);
    if (vintage) {
      for (let i = 0; i < 3; ++i) {
        const xx = i * 57 + 33;
        circle(c, xx, 39, 25, dark, chrome(c, 14, 50), 3);
        circle(c, xx, 39, 17, chrome(c, 22, 34), '#313237');
        circle(c, xx, 39, 10, '#14191b');
        line(c, xx, 39, xx - 7 + i * 6, 27, white, 2);
      }
    } else {
      dial(c, 41, 38, car.accent, 3);
      for (const [i, symbol] of ['▲', 'L', 'R'].entries()) {
        const xx = 89 + i * 33;
        box(c, xx - 15, 14, 30, 48, 4, metal(c, 14, 48), '#06080a', 2);
        text(c, symbol, xx, 33, i ? 14 : 19, i ? white : '#f64a3f');
        line(c, xx - 7, 51, xx + 7, 51, '#a4a8aa80', 2);
      }
    }
    c.restore();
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

  function speaker(c, x, y, car) {
    c.save(); c.translate(x, y);
    box(c, -93, -34, 186, 68, 13, '#15181b', '#6f757a', 2);
    for (let i = -7; i <= 7; ++i) {
      line(c, -79, i * 3.6, 79, i * 3.6, '#474c4e', 1.5);
    }
    box(c, -71, -15, 142, 30, 5, '#131619', '#595e5e', 1);
    text(c, car.name, 0, 1, 16, car.accent, 'italic bold');
    c.restore();
  }

  // Each cluster is laid out around the driver's eye line. The scale list
  // is built at the same time as the tick marks and reused on every frame.
  function binnacle(c, car) {
    const { model, accent, name, limit } = car, lamp = inks[model];
    const lido = model === 'roadster', muscle = model === 'muscle';
    const sprint = model === 'sprint', turbo = model === 'turbo', rally = model === 'rally';
    const top = turbo ? 41 : 49;
    c.beginPath(); c.moveTo(-288, 262);
    if (rally) {
      c.lineTo(-257, 74); c.lineTo(-223, top); c.lineTo(213, top); c.lineTo(254, 74);
    } else if (turbo || sprint) {
      c.lineTo(-228, top + 8); c.lineTo(218, top + 8);
    } else {
      c.bezierCurveTo(-262, 73, -236, 41, -155, 40);
      c.quadraticCurveTo(0, lido ? 88 : 7, 155, 40);
      c.bezierCurveTo(236, 41, 262, 73, 288, 262);
    }
    c.lineTo(288, 262); c.closePath();
    paint(c, shade(c, 21, 86, lido ? '#ac764b' : '#687177', '#24272b', '#080a0e'), dark, 4);
    if (rally) {
      box(c, -232, 65, 464, 172, 12, '#202732', '#606973', 2);
      [80, 207].forEach(y => [-208, 208].forEach(x => screw(c, x, y)));
      gauge(c, car.scales, 0, 136, 72, 'RPM × 1000', 1, 8, true, lamp, limit / 8000);
      box(c, -180, 104, 100, 91, 5, dark, '#7b838c', 2);
      box(c, -173, 112, 86, 56, 2, '#c6e7c7');
      text(c, 'KM/H', -130, 180, 12, lamp);
      box(c, 83, 106, 82, 90, 8, '#090f18', '#425673', 3);
      text(c, car.manual ? 'MANUAL' : 'AUTO', 124, 178, 12, lamp);
      return;
    }
    if (turbo || sprint) {
      polygon(c, [-217, 203, -184, 70, 184, 70, 217, 203],
        shade(c, 70, 133, '#04090e', turbo ? '#1d1628' : '#142a2a'), '#454c56', 3);
      text(c, name, 0, 87, 14, accent, 'italic bold');
      if (sprint) {
        gauge(c, car.scales, -108, 142, 66, 'RPM × 1000', 1, 8, false, lamp, limit / 8000);
        box(c, -30, 106, 187, 77, 5, '#081919', '#387264', 1.5);
        line(c, 90, 110, 90, 178, '#5c9993');
        text(c, 'KM/H', 30, 169, 11, lamp);
        text(c, car.manual ? 'MAN' : 'AUTO', 120, 169, 10.5, lamp);
      } else {
        for (let i = 0; i <= 8; ++i) text(c, i, -144 + 36 * i, 153, 10, i < 7 ? lamp : '#ff7766');
        text(c, 'KM/H', -102, 127, 12, lamp);
        text(c, car.manual ? 'MANUAL' : 'AUTO', 117, 127, 12, accent);
        text(c, '×1000', 178, 153, 9.5, accent);
      }
      return;
    }

    if (muscle) {
      box(c, -256, 68, 512, 154, 76, '#211914', chrome(c, 68, 154), 5);
      gauge(c, car.scales, -114, 141, 72, 'RPM × 1000', 1, 7, false, lamp, limit / 7000);
      gauge(c, car.scales, 114, 141, 72, 'KM/H', 30, 8, false, lamp);
    } else {
      if (lido) {
        box(c, -224, 105, 448, 120, 35, chrome(c, 105, 120), '#282722', 4);
        for (const x of [-192, 192]) screw(c, x, 159);
      } else {
        polygon(c, [-212, 214, -178, 68, 178, 68, 212, 214],
          shade(c, 65, 153, '#343943', '#121518'), '#595c5e', 2);
      }
      gauge(c, car.scales, -114, 142, lido ? 68 : 60, 'KM/H', 30, 8, lido, lamp);
      gauge(c, car.scales, 114, 142, lido ? 68 : 60, 'RPM × 1000', 1, 8, lido, lamp, limit / 8000);
    }
    box(c, -45, 70, 90, 139, lido ? 27 : 6, '#05080c', lido ? '#a4a59e' : '#4e4e53', 2);
    text(c, 'KM/H', 0, 123, 10, '#c4c6bf');
    line(c, -32, 132, 32, 132, '#5c6065');
    text(c, car.manual ? 'M' : 'A', -24, 155, 14, lamp);
    line(c, -15, 182, 15, 182, '#414950', 2);
  }

  function lampStrip(c, x, y, width, n, fraction, height = 8) {
    const gap = width / n;
    for (let i = 0; i < n; ++i) {
      const color = i >= n - 3 ? '#ff483d' : i >= n * .5 ? '#ffdb42' : '#45f794';
      box(c, x + gap * i, y, gap - 3, height, 2, i < n * fraction ? color : color + '29');
    }
  }
  function liveInstruments(c, car) {
    const { model, speed, rpm, limit, label, pulse } = car, lamp = inks[model];
    for (const dial of car.scales) {
      const value = dial.unit === 'KM/H' ? speed : rpm / 1000;
      needle(c, dial, value / dial.max);
    }
    const rev = rpm / limit;
    const digit = pulse > .28 ? white : lamp;
    if (model === 'turbo') {
      text(c, speed, -39, 120, 53, lamp, 'bold italic');
      text(c, label, 53, 120, 46, pulse > .28 ? white : car.accent);
      for (let i = 0; i < 40; ++i) {
        const h = 9 + Math.round(i * .65);
        const hue = i >= 36 ? '#ff5e7d' : i > 24 ? '#bb80ff' : lamp;
        box(c, -145 + i * 7.3, 197 - h, 5, h, 0, i < rpm / 200 ? hue : hue + '30');
      }
    } else if (model === 'rally') {
      text(c, speed, -130, 143, 41, '#11201c');
      text(c, label, 124, 142, 55, digit);
      lampStrip(c, 88, 93, 62, 7, (rev - .45) * 2);
    } else if (model === 'sprint') {
      text(c, speed, 30, 136, 49, lamp);
      text(c, label, 120, 136, 45, digit);
      lampStrip(c, -28, 194, 193, 13, rev, 6);
    } else {
      text(c, speed, 0, 96, 42, lamp);
      text(c, label, 7, 158, 43, digit);
      lampStrip(c, -36, 61, 75, 8, (rev - .45) * 2, 5);
    }
  }

  // Vela's faceted rim leaves a wide, flat viewing window around the VFD.
  function turboRim(c, accent) {
    const points = [-233, 78, -220, -124, -119, -216, 119, -216, 220, -124, 233, 78,
      145, 176, -145, 176];
    c.save(); c.lineJoin = 'round';
    polygon(c, points, null, '#04060b', 41);
    polygon(c, points, null, gradient(c, -220, -165, 232, -97, '#626970', '#141b20', '#3b3f45', '#10121b', '#4b515a'), 36);
    polygon(c, points, null, '#0f1218', 23);
    polygon(c, points, null, '#282836', 19);
    for (const sign of [-1, 1]) {
      c.save(); c.scale(sign, 1);
      polygon(c, [143, -211, 224, -137, 200, -111, 121, -188], metal(c, -208, 98), dark, 2);
      line(c, 136, -197, 211, -127, accent, 4);
      line(c, 154, -189, 210, -139, '#ffffff87', 1.7);
      box(c, 75, -233, 11, 34, 3, chrome(c, -233, 34));
      line(c, 223, -99, 229, -25, '#ffffff77', 2);
      c.restore();
    }
    box(c, -55, -227, 110, 22, 4, '#070a0f', '#75777e', 1.7);
    for (let i = -4; i <= 4; ++i) box(c, i * 11 - 4, -219, 8, 6, 1, i ? accent : white);
    c.restore();
  }

  // Sewn rim with an alignment stripe, cast spokes and a machined centre.
  function rim(c, car) {
    const { model, accent } = car;
    const wood = model === 'roadster';
    const rally = model === 'rally', v8 = model === 'muscle';
    const flat = model === 'sprint' || model === 'turbo';
    const radius = 240, thickness = wood || v8 ? 24 : rally ? 37 : 34;
    c.save();

    for (const sign of [-1, 1]) {
      c.save(); c.scale(sign, 1);
      const inner = rally || wood ? 8 : 13;
      polygon(c, [24, -inner, 111, -3, 228, -23, 241, 27, 134, 38, 22, 38],
        flat ? metal(c, -24, 63) : chrome(c, -24, 62), dark, 3);
      if (flat) {
        polygon(c, [139, 4, 216, -10, 211, 14, 135, 23], '#0d1419', '#697177', 1.4);
        line(c, 152, 13, 201, 4, accent, 3);
      } else if (v8) {
        line(c, 64, 16, 215, 3, '#15171b', 9);
        line(c, 64, 16, 215, 3, accent, 3);
      } else for (let i = 0; i < 3; i++) {
        circle(c, 122 + i * 30, 17 - i * 4, 9 - i, dark, '#747e85', 1.6);
      }
      c.restore();
    }
    if (model === 'turbo') turboRim(c, accent);
    else roundRim(c, car, wood, v8, rally, radius, thickness);
    if (flat) {
      if (model === 'turbo') {
        polygon(c, [-125, 9, -70, -47, 70, -47, 125, 9, 72, 60, -72, 60],
          metal(c, -47, 107), dark, 4);
        line(c, -58, -37, 58, -37, accent, 3);
        text(c, 'VELA', 0, -13, 24, white, 'bold italic');
      } else {
        box(c, -98, -37, 196, 87, 16, metal(c, -37, 87), '#040608', 4);
        box(c, -85, -27, 170, 52, 10, dark, '#515659');
        text(c, 'RS', 0, -7, 24, accent, 'bold italic');
      }
    } else {
      circle(c, 0, 0, 67, dark, '#25292d', 4);
      circle(c, 0, 0, 58, chrome(c, -58, 116), dark, 2);
      for (let i = 0; i < 8; ++i) screw(c, Math.sin(i * tau / 8) * 48, Math.cos(i * tau / 8) * 48, 4);
      circle(c, 0, 0, 38, shade(c, -38, 64, '#4d5663', '#06080d'), '#191c20', 3);
      text(c, ({ rally: 'N', roadster: 'S', muscle: 'V8', apex: 'GT' })[model], 0, -8, 24, accent, 'bold italic');
    }
    c.restore();
  }

  function roundRim(c, car, wood, v8, rally, radius, thickness) {
    const accent = car.accent;
    circle(c, 0, 0, radius, null, '#0b0c0d', thickness + 5);
    const mat = wood ? ['#ffcc7b', '#9c4b21', '#521c0d', '#a65319'] :
      ['#606166', '#21242a', '#0b0c10', '#474c50'];
    circle(c, 0, 0, radius, null, gradient(c, -180, -235, 190, 210, ...mat), thickness);
    // Alternating lit and shaded arcs suggest a rounded grip in skylight.
    const r = radius - thickness / 2;
    for (let i = 1; i < thickness; ++i) {
      const t = i / thickness;
      const shine = Math.exp(-(((t - .76) * 8) ** 2));
      const shadow = clamp((.53 - t) * 1.65) + Math.max(0, (t - .84) * 2.6);
      if (shine > .01) circle(c, 0, 0, r + i, null, 'rgba(255,251,237,' + (shine * .19) + ')', 1.5);
      if (shadow) circle(c, 0, 0, r + i, null, 'rgba(0,0,0,' + shadow + ')', 1.5);
    }
    circle(c, 0, 0, r + 2, null, '#ffffff29', 1.5);
    if (wood) {
      for (let i = -7; i <= 8; i += 3) circle(c, 0, 0, radius + i, null, '#5a230e75', 1.5);
      for (let i = 0; i < 24; ++i) screw(c, radius * Math.sin(i * tau / 24), radius * Math.cos(i * tau / 24), 3);
    } else {
      c.setLineDash([6, 5]);
      circle(c, 0, 0, radius - thickness / 2 + 5, null, accent + 'bc', 1.9);
      c.setLineDash([]);
      for (let i = 0; i < 2; i++) {
        c.beginPath(); c.arc(0, 0, 243 + i * 3, 3.65, 5.79);
        paint(c, null, '#ffffff13', 1.5);
      }
    }
    if (!(v8 || wood)) {
      box(c, -11, -radius - thickness / 2, 22, thickness + 1, 3, rally ? '#ffd74a' : accent);
      line(c, -7, -radius - 11, 7, -radius - 11, '#ffffff75', 2);
    }
    if (v8 || wood) for (const side of [-1, 1]) {
      c.save(); c.rotate(side * (wood ? .65 : .46));
      for (let k = -1; k <= 1; k += 2) {
        box(c, k * 6 - 3, -radius - 14, 6, 28, 2, chrome(c, -radius - 14, 28), '#30281d', 1);
      }
      c.restore();
    }
  }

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
      if (w >= 910) vent(c, side * 392, 156, false, '#c1434b');
      if (w >= 1450) {
        if (side > 0) buttons(c, 496, 130, 'rally');
        else lighting(c, -678, 130, { model: 'prototype', accent: '#ff4a42' });
      }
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

  function viewport(c, rect, w, h) {
    c.save();
    c.translate(rect.x, rect.y);
    c.scale(rect.w / w, rect.h / h);
    c.beginPath(); c.rect(0, 0, w, h); c.clip();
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

    // At rest only the trip computer changes, ten times a second. Avoid a
    // large GPU texture upload when the instruments would be identical.
    get frameKey() {
      if (this.path || this.pulse) return null;
      const tenths = this.model === 'rally' || this.model === 'turbo' ? Math.max(0, Math.floor(this.lastTick * 10)) : 0;
      return [this.model, this.manual, this.gear, this.speed, this.rpm, this.rotation.toFixed(4), tenths].join('/');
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
      this.scales = [];
      const driver = this.driver = Math.max(269, Math.min(w * .44, w - 455));
      this.layers = {};
      if (this.model !== 'formula') {
        this.layers.fascia = raster(w, 260, resolution, c => {
          if (this.model === 'prototype') prototype(c, w);
          else {
            fascia(c, w, driver, this);
            c.translate(driver, 0);
            binnacle(c, this);
          }
        });
      }
      this.layers.wheel = this.sequential ? raster(540, 224, resolution, c => {
        c.translate(270, 112);
        raceWheel(c, this);
      }) : raster(532, 532, resolution, c => {
        c.translate(266, 266);
        rim(c, this);
      });
      if (!this.sequential) this.layers.plate = raster(210, 210, resolution, c => plate(c, this));
    }

    draw(c, rect, dpr = 1) {
      if (!this.car || !rect.w || !rect.h) return;
      const w = Math.max(744, 260 * rect.w / rect.h);
      this.prepare(w, rect.h * dpr / 260);
      viewport(c, rect, w, 260);
      if (this.layers.fascia) c.drawImage(this.layers.fascia, 0, 0, w, 260);
      if (this.sequential) {
        this.drawRaceWheel(c, w);
      } else {
        if (this.tripX !== null) {
          c.save(); c.translate(this.tripX, 118); trip(c, this, true); c.restore();
        }
        c.translate(this.driver, 0);
        liveInstruments(c, this);
        c.save(); c.translate(346, 149); c.scale(.965, .965); c.translate(-105, -105);
        c.drawImage(this.layers.plate, 0, 0, 210, 210);
        lever(c, this);
        c.restore();
        c.translate(0, 246); c.scale(1, .923); c.rotate(this.rotation);
        c.drawImage(this.layers.wheel, -266, -266, 532, 532);
      }
      c.restore();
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
      if (!this.layers) this.prepare(744, scale * dpr);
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
