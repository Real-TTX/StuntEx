'use strict';

(function (root) {
  const box = (x, y, w, h) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  const white = '#f9f8ef', grey = '#aec1c9', amber = '#ffd06a', mint = '#5bf3ce';
  const dark = '#111c24', mono = 'Consolas, Menlo, monospace', sans = 'Arial, sans-serif';

  // All geometry and input use CSS pixels. Only the backing textures and
  // drawing buffer scale with device resolution, including after rotation.
  function layout({ width: w, height: h, safe, touch, manual, inside, replay, reset, racers, practice }) {
    const compact = w < 850 || h < 540;
    const portrait = touch && w < h;
    const inset = compact ? 8 : clamp(w * .014, 14, 26);
    const l = safe.left + inset, r = w - safe.right - inset, top = safe.top + inset;
    const base = h - safe.bottom - inset;
    const room = r - l;
    const buttons = [];
    const key = (id, x, y, width, height) => buttons.push({ id, ...box(x, y, width, height) });
    const driving = touch && !replay;
    const pad = Math.round(clamp(Math.min(room * (portrait ? .212 : .102), h * .194), 46, portrait ? 94 : 98));
    const gap = 5, gapY = 7, auxiliary = Math.round(clamp(pad * .698, 44, 58));
    const lower = Math.round(clamp(pad * 1.05, 54, 100));
    const deck = driving && portrait ? lower + auxiliary + gapY + 2 * inset + safe.bottom : 0;
    const carBase = h - deck;
    const dashH = Math.round(Math.min(w * .365, carBase * (compact ? .295 : .27), 360));
    const dash = inside ? box(0, carBase - dashH, w, dashH) : null;
    const deckBox = deck ? box(0, carBase, w, deck) : null;
    if (driving) {
      key('left', l, base - lower, pad, lower);
      key('right', l + pad + gap, base - lower, pad, lower);
      key('brake', r - pad * 2 - gap, base - lower, pad, lower);
      key('gas', r - pad, base - lower, pad, lower);
      const above = base - lower - gapY - auxiliary;
      if (manual) {
        key('down', l, above, pad, auxiliary);
        key('up', l + pad + gap, above, pad, auxiliary);
      }
      key('handbrake', r - 2 * pad - gap, above, 2 * pad + gap, auxiliary);
    }
    const command = compact ? 44 : 48;
    const cmdX = r - 2 * command - 6;
    key('camera', cmdX, top, command, command);
    key('pause', r - command, top, command, command);
    const small = room < 540;
    const clockW = Math.min(room - (r - cmdX) - 8, compact ? (racers ? 177 : 154) : 236);
    const clockH = compact ? (practice ? 42 : 53) : (practice ? 56 : 76);
    const times = box(l, top, clockW, clockH);
    const listH = racers ? (compact ? 20 : racers * 22 + 10) : 0;
    const roster = racers ? box(l, top + clockH + 3, clockW, listH) : null;
    const resetLeft = reset && small && h < 345;
    if (reset) key('reset', resetLeft ? l : cmdX, resetLeft ? top + clockH + listH + 9 : top + command + 6, 2 * command + 6, 44);
    const mapW = compact ? (small ? 94 : 106) : 162;
    const mapH = Math.round(mapW * .6);
    const map = small || !compact
      ? box(r - mapW, top + command + (reset && !resetLeft ? 56 : 7), mapW, mapH)
      : box(cmdX - mapW - 8, top, mapW, mapH);
    const mirrorSpace = (small || !compact ? cmdX : map.x) - (times.x + times.w) - 30;
    const mirrorW = Math.min(mirrorSpace, 348, w * .245, h * .45);
    const mirror = inside && racers && mirrorW >= 124 ? box(
      clamp(w / 2 - mirrorW / 2, times.x + times.w + 14, times.x + times.w + mirrorSpace + 14 - mirrorW),
      top + 5, mirrorW, mirrorW / 4) : null;
    const bottom = deck ? carBase - 8 : base;
    // Keep the entire silhouette clear in chase view. The selector sits
    // beside the speedometer, even on a short landscape phone.
    const available = room - (driving && !deck ? pad * 4 + 24 : 0);
    const meterW = Math.min(compact ? 171 : 230, available * .61);
    const meterH = compact ? Math.min(55, h * .166) : 82;
    const shiftW = Math.min(compact ? 94 : 162, available - meterW - 8);
    const shiftH = Math.min(shiftW, h * .198);
    const start = driving ? (l + r - meterW - shiftW - 8) / 2 : r - meterW - shiftW - 8;
    const meter = !inside ? box(start, bottom - meterH, meterW, meterH) : null;
    const shift = meter ? box(meter.x + meter.w + 8, bottom - shiftH, shiftW, shiftH) : null;
    const bannerY = Math.max(top + 6, mirror ? mirror.y + mirror.h + 12 : small ? top + clockH + listH + 9 : top);
    return { compact, buttons, times, roster, mirror, map, dash, deck: deckBox, meter, shift, bannerY };
  }

  function rounded(c, x, y, w, h, radius, fill, stroke, weight = 1) {
    const r = Math.min(radius, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.lineWidth = weight; c.strokeStyle = stroke; c.stroke(); }
  }
  function gradient(c, h, a, b) {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    return g;
  }
  function face(c, w, h) {
    rounded(c, .5, .5, w - 1, h - 1, 7, gradient(c, h, 'rgba(27,42,53,.95)', 'rgba(9,18,26,.92)'), '#81919a');
  }
  function label(c, text, x, y, size, color = white, align = 'left', weight = 'bold', font = sans, maxWidth) {
    c.fillStyle = color;
    c.font = weight + ' ' + size + 'px ' + font;
    c.textAlign = align;
    c.textBaseline = 'middle';
    if (maxWidth && c.measureText(text).width > maxWidth) {
      const t = String(text);
      let i = t.length;
      while (i > 1 && c.measureText(t.slice(0, i) + '…').width > maxWidth) --i;
      text = t.slice(0, i) + '…';
    }
    c.fillText(text, x, y);
  }
  function tileButton(c, { id, w, h }, pressed, focus) {
    const gas = id === 'gas', brake = id === 'brake', arrow = id === 'left' || id === 'right';
    const pedal = gas || brake;
    const bright = pressed || gas;
    const base = pressed ? (brake ? '#ff8264' : mint) : gas ? amber : 'rgba(15,28,37,.90)';
    rounded(c, 1, 1, w - 2, h - 2, 10, base, focus ? white : pressed ? white : gas ? '#ffe4a3' : '#93a3ab', focus ? 3 : 1.5);
    rounded(c, 3, 3, w - 6, h - 7, 8, gradient(c, h, '#ffffff20', '#ffffff00'));
    const ink = bright ? dark : white;
    c.lineCap = c.lineJoin = 'round';
    c.lineWidth = 2;
    c.strokeStyle = ink;
    c.fillStyle = ink;
    const x = w / 2, y = h / 2;
    if (arrow) {
      c.translate(x, y);
      c.scale(id === 'left' ? -1 : 1, 1);
      const a = Math.min(13, .155 * w);
      c.beginPath();
      c.moveTo(-a * .53, -a);
      c.lineTo(a * .55, 0);
      c.lineTo(-a * .53, a);
      c.lineWidth = 4;
      c.stroke();
    } else if (pedal) {
      c.fillStyle = bright ? '#0c1a2655' : '#ef7e68';
      for (let i = -2; i <= 2; i++) c.fillRect(x - 1.5 + i * w * .13, 9, 3, h * .22);
      label(c, gas ? 'GAS' : 'BREMSE', x, h * .635, clamp(w * .19, 10, 15), ink, 'center');
    } else if (id === 'camera') {
      rounded(c, x - 11, y - 7, 22, 16, 3, null, ink, 2);
      c.fillRect(x - 5, y - 10, 10, 3);
      c.beginPath(); c.arc(x, y + 1, 4.5, 0, Math.PI * 2); c.stroke();
    } else if (id === 'pause') {
      for (const i of [-1, 1]) rounded(c, x - 2.5 + 5 * i, y - 8, 5, 16, 1, ink);
    } else if (id === 'handbrake') {
      const icon = x - (w < 110 ? 33 : 38);
      c.beginPath(); c.arc(icon, y, 8, 0, Math.PI * 2); c.stroke();
      label(c, '!', icon, y + 1, 12, ink, 'center');
      label(c, 'Handbremse', x + 12, y + 1, w < 110 ? 10 : 12, ink, 'center');
    } else if (id === 'reset') {
      label(c, 'Zurücksetzen', x, y + 1, 12, pressed ? dark : amber, 'center');
    } else label(c, id === 'up' ? '+' : '−', x, y + 1, 26, ink, 'center');
  }

  // A single orthographic pass in the game's WebGL framebuffer. Separate
  // textures keep a ticking clock from reuploading a full phone screen.
  class RaceHud {
    constructor(renderer, cockpit, touch) {
      this.renderer = renderer;
      this.cockpit = cockpit;
      this.touch = touch;
      this.scene = new THREE.Scene();
      this.camera = new THREE.OrthographicCamera(0, 1, 1, 0, 0, 2);
      this.camera.position.z = 1;
      this.layers = new Map();
      this.plane = new THREE.PlaneGeometry(1, 1);
    }
    resize(w, h, safe, mobile) {
      this.width = w;
      this.height = h;
      this.safe = safe;
      this.mobile = mobile;
      this.dpr = this.renderer.getPixelRatio();
      this.camera.right = w;
      this.camera.top = h;
      this.camera.updateProjectionMatrix();
      this.previous = null;
    }
    tile(id, rect, key, paint) {
      if (!rect || rect.w <= 0 || rect.h <= 0) return;
      let layer = this.layers.get(id);
      if (!layer) {
        const canvas = document.createElement('canvas');
        const texture = new THREE.CanvasTexture(canvas);
        texture.generateMipmaps = false;
        texture.minFilter = texture.magFilter = THREE.LinearFilter;
        const material = new THREE.MeshBasicMaterial({
          map: texture, transparent: true, depthWrite: false, depthTest: false, toneMapped: false
        });
        const mesh = new THREE.Mesh(this.plane, material);
        this.scene.add(mesh);
        layer = { c: canvas.getContext('2d'), mesh, canvas, texture };
        this.layers.set(id, layer);
      }
      const { mesh, canvas, c, texture } = layer;
      const { w, h } = rect;
      mesh.visible = true;
      mesh.renderOrder = ++this.order;
      mesh.position.set(rect.x + w / 2, this.height - rect.y - h / 2, 0);
      mesh.scale.set(w, h, 1);
      const dpr = Math.min(this.dpr, this.renderer.capabilities.maxTextureSize / Math.max(w, h));
      const pw = id === 'dim' ? 1 : Math.round(w * dpr), ph = id === 'dim' ? 1 : Math.round(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
        layer.key = undefined;
      }
      if (key !== null && layer.key === key) return;
      layer.key = key;
      c.save();
      c.scale(pw / w, ph / h);
      c.clearRect(0, 0, w, h);
      paint(c, w, h, dpr);
      c.restore();
      texture.needsUpdate = true;
    }
    destroy() {
      for (const { texture, mesh, canvas } of this.layers.values()) {
        texture.dispose();
        mesh.material.dispose();
        canvas.width = canvas.height = 1;
      }
      this.layers.clear();
      this.plane.dispose();
      this.cockpit.destroy();
      this.touch.destroy();
    }
    // Each button has one hit rectangle, shared with the touch controller.
    // The semantic controls remain available for keyboard and VoiceOver.
    prepare(data) {
      const { inside, replay, reset, menu, manual, order, practice } = data;
      const key = [inside, replay, reset, menu.open, manual, order.length, practice].join('/');
      if (this.previous !== key) {
        this.previous = key;
        this.slots = layout({ width: this.width, height: this.height, safe: this.safe, touch: this.mobile,
          inside, replay, reset, manual, racers: order.length, practice });
        this.touch.layout(menu.open ? [] : this.slots.buttons);
        for (const rect of this.slots.buttons) {
          const el = document.getElementById(rect.id === 'reset' ? 'reset-car' : rect.id);
          if (el?.tagName === 'BUTTON') this.place(el, rect);
        }
      }
      return this.slots.mirror;
    }
    place(el, rect) {
      Object.assign(el.style, {
        left: rect.x + 'px', top: rect.y + 'px', width: rect.w + 'px', height: rect.h + 'px'
      });
    }
    timing(data) {
      const { compact, times, roster } = this.slots;
      const { track, order, clock, best, practice, replay, gates } = data;
      const rank = order.find(row => row.driver.id === 'player')?.rank;
      const pad = compact ? 9 : 13;
      this.tile('times', times, [track, clock, best, rank, gates, practice, replay].join('/'), (c, w, h) => {
        face(c, w, h);
        rounded(c, 1, 7, 3, h - 14, 1, amber);
        if (practice) {
          label(c, practice.toUpperCase(), pad, h * .31, compact ? 10 : 11, amber, 'left', 'bold', sans, w - pad * 2);
          label(c, track, pad, h * .68, compact ? 14 : 18, white, 'left', 'bold', sans, w - pad * 2);
          return;
        }
        const title = replay ? 'REPLAY' : track.toUpperCase();
        const badge = rank ? (compact ? 46 : 61) : 0;
        label(c, title, pad, h * .245, compact ? 10 : 12, grey, 'left', 'bold', sans, w - pad * 2 - badge);
        if (rank) {
          rounded(c, w - badge - 6, 5, badge, compact ? 17 : 22, 3, amber);
          label(c, rank + ' / ' + order.length, w - 6 - badge / 2, compact ? 14 : 17, compact ? 12 : 15, dark, 'center');
        }
        label(c, clock, pad, h * .65, compact ? 19 : 29, white, 'left', 'bold', mono);
        if (!rank && best) {
          label(c, 'BESTE', w - pad, h * .49, compact ? 8 : 10, grey, 'right');
          label(c, best, w - pad, h * .76, compact ? 11 : 14, mint, 'right', 'bold', mono);
        } else {
          label(c, 'TORE', w - pad, h * .55, compact ? 8 : 10, grey, 'right');
          label(c, gates, w - pad, h * .79, compact ? 11 : 14, mint, 'right', 'bold', mono);
        }
      });
      if (roster) this.tile('roster', roster, order.map(o => o.driver.id + o.rank + o.finishTime).join('/'), (c,w,h) => {
        face(c, w, h);
        order.forEach(({ driver, rank, finishTime, model }, i) => {
          const x = compact ? Math.round(i * w / order.length + w / order.length / 2) : 38;
          const y = compact ? h / 2 : 16 + i * 22;
          const me = driver.id === 'player';
          if (!compact) label(c, rank, 13, y, 12, grey, 'center', 'bold', mono);
          rounded(c, x - 12, y - 7, 24, 14, 3, driver.color);
          label(c, me ? 'DU' : driver.number, x, y + .5, 11, dark, 'center', 'bold');
          if (compact) return;
          label(c, driver.name.split(' ')[0], 59, y, 13, me ? amber : white);
          label(c, finishTime == null ? model : StuntsGame.fmt(finishTime).replace('.', ','),
            w - 12, y, 12, finishTime == null ? grey : mint, 'right', 'bold', finishTime == null ? sans : mono);
        });
      });
    }
    speed(data) {
      const { compact, meter, shift } = this.slots;
      const { kmh, gear, rpm, model, view, manual } = data;
      this.tile('speed', meter, [kmh, gear, rpm, view].join('/'), (c,w,h) => {
        face(c, w, h);
        if (w < 144 || h < 52) {
          c.scale(w / 144, h / 55);
          w = 144;
          h = 55;
        }
        label(c, kmh, 11, h * .41, compact ? 28 : 39, white, 'left', 'italic bold');
        label(c, 'km/h', compact ? 69 : 88, h * .49, compact ? 11 : 12, grey);
        rounded(c, w - 46, 7, 37, compact ? 28 : 37, 4, amber);
        label(c, gear, w - 27, compact ? 22 : 27, compact ? 20 : 26, dark, 'center', 'bold', mono);
        const step = (w - 20) / 22;
        for (let i = 0; i < 22; i++) {
          c.fillStyle = i >= rpm ? '#465964' : i > 18 ? '#ff6050' : i > 14 ? amber : mint;
          c.fillRect(10 + i * step, compact ? h - 14 : h - 30, step - 1.5, 6);
        }
        if (!compact) {
          label(c, model, 10, h - 12, 11, grey);
          label(c, view, w - 10, h - 12, 11, grey, 'right');
        }
      });
      if (this.cockpit.shifting || (manual && !compact)) {
        this.tile('selector', shift, this.cockpit.frameKey, (c,w,h,dpr) => this.cockpit.drawShift(c, box(0,0,w,h), dpr));
      }
    }
    draw(data) {
      const { compact, dash, deck, map, mirror, buttons, bannerY } = this.slots;
      this.order = 0;
      for (const layer of this.layers.values()) layer.mesh.visible = false;
      this.tile('dash', dash, this.cockpit.frameKey, (c,w,h,dpr) => this.cockpit.draw(c, box(0,0,w,h), dpr));
      this.tile('deck', deck, 'deck', (c,w,h) => {
        c.fillStyle = gradient(c, h, '#263139', '#0b1219');
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#74878c';
        c.fillRect(0, 0, w, 1);
      });
      if (mirror) {
        this.tile('mirror', box(mirror.x - 6, mirror.y - 5, mirror.w + 12, mirror.h + 10), 'frame', (c,w,h) => {
          rounded(c, 1, 1, w - 2, h - 2, 9, gradient(c, h, '#48545b', '#151a1e'), '#1a1b1b', 2);
          rounded(c, 5, 4, w - 10, h - 8, 5, null, '#0f171b', 3);
          c.globalCompositeOperation = 'destination-out';
          rounded(c, 6, 5, w - 12, h - 10, 4, 'black');
        });
      }
      this.timing(data);
      this.tile('map', map, null, (c,w,h) => {
        face(c, w, h);
        const legend = !data.practice && !data.order.length && data.best;
        const height = h - (legend ? 16 : 0);
        const width = Math.min(w - 6, height * 1.875);
        c.drawImage(data.map, (w - width) / 2, 2, width, height - 4);
        if (legend) label(c, 'TORE   ' + data.gates, w / 2, h - 9, compact ? 10 : 12, mint, 'center');
      });
      if (!data.inside) this.speed(data);
      for (const rect of buttons) {
        const { id } = rect;
        const pressed = this.touch.active(id);
        const focus = document.activeElement?.id === (id === 'reset' ? 'reset-car' : id);
        this.tile(id, rect, pressed + '/' + focus, c => tileButton(c, rect, pressed, focus));
      }
      const msg = data.notice;
      if (msg) {
        const size = compact ? 40 : 57;
        const width = size * 1.7;
        this.tile('countdown', box((this.width - width) / 2, bannerY, width, size), msg, (c,w,h) => {
          face(c,w,h);
          label(c, msg, w / 2, h * .53, msg.length > 1 ? h * .57 : h * .78, msg.length > 1 ? mint : amber, 'center', 'italic bold');
        });
      } else if (data.flash) {
        const width = Math.min(this.width - 18, data.flash.length * 7.6 + 30);
        const y = compact ? Math.max(bannerY, this.slots.times.y + this.slots.times.h + 26) : bannerY;
        this.tile('flash', box((this.width - width) / 2, y, width, 29), data.flash, (c,w,h) => {
          face(c,w,h);
          label(c, data.flash, w / 2, h / 2, 13, white, 'center', 'bold', sans, w - 14);
        });
      }
      if (data.menu.open) this.menu(data);
      const clear = this.renderer.autoClear;
      this.renderer.autoClear = false;
      try { this.renderer.render(this.scene, this.camera); }
      finally { this.renderer.autoClear = clear; }
    }
    menu(data) {
      const byId = id => document.getElementById(id);
      const help = byId('help').getAttribute('aria-expanded') === 'true';
      const rows = [...byId('standings').children];
      const result = byId('result').hidden ? '' : byId('result').textContent;
      const title = help ? 'Steuerung' : byId('menu-title').textContent;
      const width = this.width - this.safe.left - this.safe.right - 14;
      const height = this.height - this.safe.top - this.safe.bottom - 12;
      const wide = height < 490 && width >= 407 && !help;
      const compact = width < 410 || height < 475;
      const pad = compact ? 12 : 20;
      const w = Math.min(width, wide ? 710 : 488);
      const btnH = compact ? 44 : 50, gap = 6;
      const controls = help ? ['help'] : ['resume', 'restart', 'recover', 'sound', 'help', 'garage'];
      const header = compact ? 60 : 84;
      const left = wide ? Math.floor(w * .51) : w - pad * 2;
      const actionW = (wide ? w - left - 3 * pad : left);
      const actionH = (help ? 1 : 3) * (btnH + gap) - gap;
      const rowH = Math.min(compact ? 27 : 34,
        Math.floor((height - header - pad - (wide ? 0 : actionH + 10)) / Math.max(1, rows.length)));
      const contentH = help ? 235 : rows.length ? rowH * rows.length : result ? 32 : 0;
      const h = Math.min(height, header + pad + (wide ? Math.max(contentH, actionH) : contentH + actionH + 10));
      const rect = box((width - w) / 2 + this.safe.left + 7, (height - h) / 2 + this.safe.top + 6, w, h);
      const startX = wide ? left + 2 * pad : pad;
      const startY = h - pad - actionH;
      const buttons = [];
      for (let i = 0; i < controls.length; i++) {
        const id = controls[i], el = byId(id);
        if (el.hidden) continue;
        const full = help || (id === 'sound' && byId('recover').hidden);
        const b = (actionW - gap) / 2;
        const area = box(startX + (full ? 0 : (i % 2) * (b + gap)), startY + Math.floor(i / 2) * (btnH + gap),
          full ? actionW : b, btnH);
        this.place(el, { ...area, x: area.x + rect.x, y: area.y + rect.y });
        buttons.push({ id, el, area });
      }
      this.tile('dim', box(0,0,this.width,this.height), 'dim', (c,w,h) => {
        c.fillStyle = '#050c14ad';
        c.fillRect(0, 0, w, h);
      });
      this.tile('dialog', rect, null, (c,w,h) => {
        face(c,w,h);
        rounded(c, pad, 0, 58, 4, 1, amber);
        label(c, byId('race-setup').textContent, pad, compact ? 17 : 25, compact ? 11 : 13, amber, 'left', 'bold', sans, w - pad * 2);
        label(c, title, pad, compact ? 40 : 56, compact ? 23 : 32, white, 'left', 'bold', sans, w - pad * 2);
        if (help) {
          const lines = [...byId('help-list').children].filter(item => !item.hidden);
          const rh = Math.min(31, (startY - header - 6) / lines.length);
          lines.forEach((node, i) => {
            const y = header + rh * (i + .5);
            label(c, node.firstElementChild.textContent, pad, y, 12, grey);
            label(c, node.lastElementChild.textContent, w - pad, y, 12, white, 'right', 'bold', sans, w * .57);
          });
        } else {
          if (result) label(c, result, pad, header + 12, 15, mint);
          rows.forEach((row, i) => {
            const [place, number, name, model, score] = [...row.children].map(node => node.textContent);
            const y = header + i * rowH, center = y + rowH / 2;
            const color = row.style.getPropertyValue('--driver');
            c.fillStyle = row.classList.contains('self') ? '#ffce7522' : '#ffffff09';
            c.fillRect(pad, y, left, rowH - 2);
            label(c, place, pad + 11, center, 12, grey, 'center');
            rounded(c, pad + 23, center - 9, 24, 17, 3, color);
            label(c, number, pad + 35, center, 12, dark, 'center');
            label(c, left < 235 ? name.split(' ')[0] : name, pad + 54, center, 13, white);
            if (left > 332) label(c, model, pad + 159, center, 12, grey, 'left', 'normal', sans, left - 251);
            label(c, score, pad + left - 6, center, 12, mint, 'right', 'bold', mono);
          });
        }
        for (const { id, el, area: a } of buttons) {
          const primary = id === 'resume' || help;
          const focused = document.activeElement === el;
          rounded(c, a.x, a.y, a.w, a.h, 6, primary ? amber : '#263943', focused ? white : '#617884', focused ? 2 : 1);
          label(c, el.textContent.trim(), a.x + a.w / 2, a.y + a.h / 2, compact ? 12 : 14, primary ? dark : white,
            'center', 'bold', sans, a.w - 6);
        }
      });
    }
  }

  RaceHud.layout = layout;
  root.StuntExHud = RaceHud;
})(globalThis);
