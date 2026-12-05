'use strict';

(function cockpitModule() {
  const tau = Math.PI * 2;
  const halfSweep = 132;
  let instanceCount = 0;

  const gradients = `
    <linearGradient id="cp-dash" x2=".22" y2="1" gradientUnits="objectBoundingBox">
      <stop stop-color="#647077"/><stop offset=".18" stop-color="#39454b"/>
      <stop offset=".38" stop-color="#253137"/><stop offset=".8" stop-color="#1b2226"/><stop offset="1" stop-color="#151b1e"/>
    </linearGradient>
    <linearGradient id="cp-cap" x2=".1" y2="1">
      <stop stop-color="#848986"/><stop offset=".09" stop-color="#4f5b5e"/><stop offset=".5" stop-color="#324044"/><stop offset="1" stop-color="#252c2e"/>
    </linearGradient>
    <linearGradient id="cp-chrome" x1=".12" x2=".83" y2="1">
      <stop stop-color="#f0ebd9"/><stop offset=".15" stop-color="#919797"/><stop offset=".38" stop-color="#343e41"/>
      <stop offset=".52" stop-color="#7a8080"/><stop offset=".76" stop-color="#383e42"/><stop offset=".94" stop-color="#c5c6b9"/><stop offset="1" stop-color="#606b70"/>
    </linearGradient>
    <linearGradient id="cp-metal" x1=".1" x2=".9" y2="1">
      <stop stop-color="#c7c4b8"/><stop offset=".24" stop-color="#ded9c8"/>
      <stop offset=".52" stop-color="#adb0a7"/><stop offset=".77" stop-color="#8f9796"/><stop offset="1" stop-color="#b5b6ab"/>
    </linearGradient>
    <radialGradient id="cp-face" cx=".35" cy=".2" r=".93">
      <stop stop-color="#39474c"/><stop offset=".51" stop-color="#1d292f"/><stop offset="1" stop-color="#10181e"/>
    </radialGradient>
    <linearGradient id="cp-leather" x1=".15" x2=".8" y2="1">
      <stop stop-color="#646765"/><stop offset=".16" stop-color="#353d3e"/><stop offset=".46" stop-color="#161d20"/>
      <stop offset=".75" stop-color="#343b3c"/><stop offset="1" stop-color="#101619"/>
    </linearGradient>
    <radialGradient id="cp-ball" cx=".32" cy=".2" r=".83">
      <stop stop-color="#eae6d6"/><stop offset=".14" stop-color="#a7adaa"/><stop offset=".44" stop-color="#687677"/>
      <stop offset=".59" stop-color="#3a474a"/><stop offset=".83" stop-color="#1a2529"/><stop offset="1" stop-color="#4a5555"/>
    </radialGradient>
    <pattern id="cp-grain" width="7" height="6" patternUnits="userSpaceOnUse">
      <path d="M.6 1.8l1.5-.3m1.7 2.4l1.2-.5m1.2 2l1-.3" fill="none" stroke="#cfcec0" stroke-opacity=".14" stroke-width=".65"/>
      <path d="M1 3.9l1.6-.4M4 .6l1.2-.3" stroke="#0c1214" stroke-opacity=".28" stroke-width=".9"/>
    </pattern>
    <pattern id="cp-brush" width="55" height="5" patternUnits="userSpaceOnUse">
      <path d="M0 .6h55m-49 2.1h13m10-.5h14m-40 1.9h6" fill="none" stroke="#fff9e4" stroke-opacity=".28" stroke-width=".6"/>
    </pattern>`;

  function pointAt(radius, degrees) {
    const angle = degrees / 360 * tau;
    return `${(Math.sin(angle) * radius).toFixed(2)} ${(-Math.cos(angle) * radius).toFixed(2)}`;
  }

  function gauge(kind) {
    const isTach = kind === 'tach';
    const divisions = isTach ? 8 : 12;
    const steps = divisions * 4;
    let scale = '';
    for (let i = 0; i <= steps; i++) {
      const angle = -halfSweep + 2 * halfSweep * i / steps;
      const major = i % 4 === 0;
      const color = major ? '#fff1cb' : '#a2a9a2';
      scale += `<path d="M${pointAt(major ? 48 : 53, angle)} L${pointAt(57, angle)}" stroke="${color}" stroke-width="${major ? 2.6 : 1.3}"/>`;
      if (major && (isTach || i % 8 === 0)) {
        const [x, y] = pointAt(40, angle).split(' ');
        scale += `<text x="${x}" y="${y}" dy=".35em" fill="${color}">${isTach ? i / 4 : i * 5}</text>`;
      }
    }
    return `<circle cy="3" r="66.5" fill="#141b1d"/>
      <circle r="65" fill="url(#cp-chrome)"/><circle r="62.6" fill="#141c20"/>
      <circle r="59.5" fill="url(#cp-face)" stroke="#4f5958" stroke-width="1.2"/>
      <g font-size="${isTach ? 11 : 9.5}" font-weight="650" text-anchor="middle">${scale}</g>
      ${isTach ? '<path data-part="redline" fill="none" stroke="#f28059" stroke-width="2.7"/>' : ''}
      <text y="20" font-size="7.5" font-weight="650" fill="#c2c8bc" text-anchor="middle" letter-spacing=".8">${isTach ? '×1000 / MIN' : 'KM/H'}</text>
      <path d="M-20 23h40v15h-40z" fill="#0c1619" stroke="#4b5651"/>
      <text data-part="${kind}-value" y="35.3" fill="#f3c383" font-size="${isTach ? 12 : 14}" font-family="Consolas,monospace" text-anchor="middle"></text>
      <g data-part="${kind}-needle">
        <path d="M-.8-53L2.4-8l1.8 16-6.7.8L-2.2-8z" fill="#0a1013" opacity=".8" transform="translate(1.3 1.8)"/>
        <path d="M-.65-53L2-10l.9 18H-3l1-18z" fill="#ff864b"/>
        <path d="M-.65-52l.9 39" stroke="#ffda91" stroke-width="1"/>
      </g>
      <circle r="5.4" fill="url(#cp-chrome)"/><circle r="3.1" fill="#263134"/>
      <path d="M-51 -23A56 56 0 0 1 36 -43" fill="none" stroke="#fff" opacity=".13" stroke-width="1.3"/>`;
  }

  function wheel() {
    // The spoke openings reveal the binnacle behind the turning wheel.
    return `<g stroke-linejoin="round">
      <circle r="120" fill="none" stroke="#10171a" stroke-width="27"/>
      <circle r="120" fill="none" stroke="url(#cp-leather)" stroke-width="23"/>
      <circle r="120" fill="none" stroke="url(#cp-grain)" stroke-width="22"/>
      <circle r="129.7" fill="none" stroke="#96998f" opacity=".35" stroke-width="1.5"/>
      <circle r="110.4" fill="none" stroke="#b09b7d" stroke-width="1.5" stroke-dasharray="3.4 4.2" opacity=".74"/>
      <path d="M-112-23l78 13q20-10 34-10t34 10l78-13-1 18L41 20Q25 30 18 47l-8 66H-9l-10-66Q-26 28-42 20l-68-25z" fill="#151d20" stroke="#10161a" stroke-width="5"/>
      <path d="M-112-23l79 15q14-8 33-9t33 9l79-15-2 14L37 15Q19 27 13 45l-6 68H-6l-9-67Q-23 27-40 13l-71-21z" fill="url(#cp-chrome)" stroke="#747975"/>
      <g fill="#172024" stroke="#989d95" stroke-width="1.1">
        <path d="M-91-12l39 9-6 4-34-8zM91-12L52-3l6 4 34-8z"/>
        <path d="M-4 49q4-6 8 0l-2 44h-3z"/>
      </g>
      <rect x="-40" y="-25" width="80" height="59" rx="22" fill="url(#cp-leather)" stroke="#131a1c" stroke-width="3"/>
      <rect x="-36" y="-21" width="72" height="51" rx="20" fill="url(#cp-grain)" stroke="#91958a" stroke-opacity=".31"/>
      <path d="M-13 7L-3-9h6L-7 7zm14 0L8-4l5 8-2 3z" fill="#d2c49f"/>
      <text data-part="model" y="21" fill="#d0ccbc" font-size="7.5" font-weight="700" letter-spacing="1.4" text-anchor="middle"></text>
      <path data-part="stripe" d="M-6.2-131q6.2-.4 12.4 0l-.9 21q-5.3-.4-10.6 0z" stroke="#362f29" stroke-width="1.2"/>
    </g>`;
  }

  function gearbox() {
    const fastener = (x, y) => `<g transform="translate(${x} ${y})"><circle r="4" fill="#697271" stroke="#dee0d3"/><path d="M-1.6.7l3.2-1.4" stroke="#2b383b" stroke-width="1.6"/></g>`;
    return `<g transform="skewX(-7)">
      <path d="M-132 107l17-141q5-63 25-71l165-5q25 4 35 33l26 184z" fill="url(#cp-leather)" stroke="#141a1d" stroke-width="3"/>
      <path d="M-128 107l17-140q7-61 24-67l165-7q14 1 24 19" fill="none" stroke="#b09a78" stroke-width="1.3" stroke-dasharray="4.3 4.2" opacity=".8"/>
      <path d="M-132 107l17-141q5-63 25-71l165-5q25 4 35 33l26 184z" fill="url(#cp-grain)"/>
      <rect x="-91" y="-83" width="182" height="177" rx="18" fill="#172024" stroke="#485256" stroke-width="3"/>
      <rect x="-83" y="-78" width="166" height="163" rx="15" fill="url(#cp-chrome)" stroke="#101719" stroke-width="2.5"/>
      <rect x="-79" y="-75" width="158" height="155" rx="12" fill="url(#cp-metal)" stroke="#737f7e"/>
      <rect x="-79" y="-75" width="158" height="155" rx="12" fill="url(#cp-brush)"/>
      ${fastener(-69,-63)}${fastener(69,-63)}${fastener(-69,68)}${fastener(69,68)}
      <g stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path data-part="gate-bevel" stroke="#eee8d7" stroke-width="14" transform="translate(0 1.7)"/>
        <path data-part="gate-cut" stroke="#5b6564" stroke-width="13"/>
        <path data-part="gate-hole" stroke="#192225" stroke-width="10"/>
      </g>
      <g data-part="gate-labels" fill="#283437" text-anchor="middle" font-size="13" font-weight="750"></g>
      <rect x="-35" y="55" width="70" height="19" rx="3" fill="#283336" stroke="#e1dfd0"/>
      <text data-part="transmission" x="-7" y="67.8" fill="#e1ddd0" text-anchor="middle" font-size="8.5" font-weight="650" letter-spacing=".8"></text>
      <text data-part="gear-value" x="23" y="70" fill="#ffcd88" text-anchor="middle" font-size="16" font-family="Consolas,monospace" font-weight="700"></text>
      <g data-part="lever">
        <ellipse cx="9" cy="3" rx="21" ry="8" fill="#111a1b" opacity=".25"/>
        <path d="M-4 2l-3-27 10-1 3 26q-1 6-10 2z" fill="url(#cp-chrome)" stroke="#47514f" stroke-width="1.4"/>
        <ellipse cx="-2" cy="-26" rx="15.7" ry="15" fill="url(#cp-ball)" stroke="#283538" stroke-width="1.5"/>
        <path d="M-13-32q6-8 15-6" fill="none" stroke="#eee8d5" opacity=".64" stroke-width="1.3"/>
        <path d="M-11-18q10 6 19-1" fill="none" stroke="#a2aaa3" opacity=".68" stroke-width="1"/>
        <ellipse cx="-2" cy="-27" rx="8.6" ry="7.5" fill="#273639" stroke="#a0a698" stroke-width=".8"/>
        <text data-part="engaged" x="-2" y="-23.2" fill="#f3d9a1" font-size="10.6" font-weight="750" text-anchor="middle"></text>
      </g>
    </g>`;
  }

  function vent() {
    let slats = '';
    for (let i = 0; i < 6; i++) {
      const y = -14 + i * 5.3;
      slats += `<path d="M-68 ${y}h136" stroke="#515b5c" stroke-width="2"/><path d="M-68 ${y + 1.8}h136" stroke="#202a2d"/>`;
    }
    return `<rect x="-76" y="-22" width="152" height="45" rx="8" fill="#182024" stroke="#626e70" stroke-width="2"/>
      <rect x="-71" y="-18" width="142" height="37" rx="5" fill="#11191c"/>${slats}
      <rect x="-2.5" y="-16" width="5" height="33" rx="2" fill="url(#cp-chrome)"/>`;
  }

  class StuntExCockpit {
    constructor(container) {
      this.container = container;
      this.plate = [];
      this.gear = null;
      this.gateCount = 0;
      this.knob = [0, 0];
      this.prefix = `stuntex-cockpit-${++instanceCount}-`;
      container.classList.add('stuntex-cockpit');
      container.setAttribute('aria-hidden', 'true');
      const graphic = `<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" aria-hidden="true">
        <defs>${gradients}</defs>
        <path data-part="shell" fill="url(#cp-dash)" stroke="#141a1d" stroke-width="4"/>
        <path data-part="surface" fill="url(#cp-cap)"/>
        <path data-part="texture" fill="url(#cp-grain)"/>
        <path data-part="seam" fill="none" stroke="#ad9374" stroke-width="1.4" stroke-dasharray="4.3 4.2" opacity=".78"/>
        <g data-part="vent">${vent()}</g>
        <g data-part="cluster">
          <path d="M-178 166l11-79q5-35 45-52Q-60 8 13 11q102 0 149 44 14 12 18 33l12 77-13 16h-346z" fill="#20282b" stroke="#151b1e" stroke-width="4"/>
          <path d="M-178 161l12-77q6-31 45-47Q-61 12 13 14q104 0 148 45l8 13Q116 40 14 39q-122-1-176 58l-13 64z" fill="url(#cp-cap)"/>
          <path d="M-161 94q54-65 175-62 96 1 151 42" fill="none" stroke="#b0a18a" stroke-width="1.3" stroke-dasharray="5 4" opacity=".72"/>
          <g transform="translate(-69 113)">${gauge('speed')}</g><g transform="translate(70 113)">${gauge('tach')}</g>
        </g>
        <g data-part="shifter">${gearbox()}</g>
        <g data-part="wheel-mount"><g data-part="wheel">${wheel()}</g></g>
      </svg>`;
      container.innerHTML = graphic.replaceAll('cp-', this.prefix);
      this.svg = container.firstElementChild;
      this.parts = {};
      for (const element of this.svg.querySelectorAll('[data-part]')) this.parts[element.dataset.part] = element;
      this.observer = new ResizeObserver(() => this.resize());
      this.observer.observe(container);
      this.resize();
    }

    resize() {
      const { width, height } = this.container.getBoundingClientRect();
      if (!width || !height) return;
      const w = 300 * width / height;
      this.svg.setAttribute('viewBox', `0 0 ${w} 300`);
      const driver = w * (w < 820 ? .325 : .416);
      const shifter = w < 820 ? w * .81 : Math.min(w * .77, driver + 475);
      const topEdge = `M-4 83 Q${driver * .42} 82 ${driver - 154} 57 Q${driver} -2 ${driver + 160} 55 Q${shifter - 75} 76 ${shifter} 76 L${w + 4} 60`;
      const lip = `Q${shifter - 28} 103 ${driver + 183} 88 Q${driver + 75} 48 ${driver - 155} 90 Q${driver * .6} 109 -4 112`;
      this.parts.shell.setAttribute('d', `${topEdge}V305H-4Z`);
      this.parts.surface.setAttribute('d', `${topEdge}v29 ${lip}Z`);
      this.parts.texture.setAttribute('d', `${topEdge}V305H-4Z`);
      this.parts.seam.setAttribute('d', `M${w + 4} 94 ${lip}`);
      this.parts.cluster.setAttribute('transform', `translate(${driver} 5)`);
      this.parts['wheel-mount'].setAttribute('transform', `translate(${driver} 264) scale(1.16 .87)`);
      this.parts.shifter.setAttribute('transform', `translate(${shifter} 201)`);
      const ventX = Math.min(shifter + 239, w - 98);
      this.parts.vent.style.display = ventX - shifter > 176 ? '' : 'none';
      this.parts.vent.setAttribute('transform', `translate(${ventX} 131) skewX(-5)`);
    }

    setGates(count) {
      const positions = { 0: [0, 0] };
      const labels = [];
      const paths = [];
      const columns = count === 6 ? [-54,-18,18,54] : [-40,0,40];
      for (let i = 1; i <= count; i++) positions[i] = [columns[Math.floor((i - 1) / 2)], i % 2 ? -28 : 28];
      positions[-1] = [columns[columns.length - 1], 28];
      for (const [gear, [x, y]] of Object.entries(positions)) {
        if (gear === '0') continue;
        paths.push(`M${x} 0v${y}`);
        labels.push(`<text x="${x}" y="${y < 0 ? -43 : 48}">${gear === '-1' ? 'R' : gear}</text>`);
      }
      paths.push(`M${columns[0]} 0H${columns[columns.length - 1]}`);
      for (const part of ['gate-bevel','gate-cut','gate-hole']) this.parts[part].setAttribute('d', paths.join(' '));
      this.parts['gate-labels'].innerHTML = labels.join('');
      this.positions = positions;
      this.gateCount = count;
      this.gear = null;
    }

    shift(target, now) {
      if (this.gear === null) {
        this.knob = target.slice();
        this.parts.lever.setAttribute('transform', `translate(${target.join(' ')})`);
        this.plate = [];
        return;
      }
      const [x, y] = this.knob;
      // The rod must cross the neutral channel before moving into the next slot.
      this.plate = [[x,y], [x,0], [target[0],0], target];
      this.travel = Math.abs(y) + Math.abs(target[0] - x) + Math.abs(target[1]);
      this.shiftStart = now;
    }

    moveLever(now) {
      const elapsed = Math.min(1, (now - this.shiftStart) / 235);
      const progress = elapsed * elapsed * (3 - 2 * elapsed);
      let distance = this.travel * progress;
      let [x, y] = this.plate[0];
      for (const end of this.plate.slice(1)) {
        const dx = end[0] - x, dy = end[1] - y, length = Math.abs(dx) + Math.abs(dy);
        if (distance < length) {
          x += dx * distance / length;
          y += dy * distance / length;
          break;
        }
        distance -= length;
        [x, y] = end;
      }
      this.knob = [x, y];
      this.parts.lever.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
      if (elapsed === 1) this.plate = [];
    }

    update(car) {
      if (this.container.hidden) return;
      const count = Math.max(4, Math.min(6, Math.round(car.spec?.numGears || 5)));
      if (count !== this.gateCount) this.setGates(count);
      const maxRpm = car.spec?.maxRpm || 7250;
      if (maxRpm !== this.maxRpm) {
        const start = halfSweep * (Math.min(maxRpm / 8000, 1) * 2 - 1);
        this.parts.redline.setAttribute('d', `M${pointAt(58, start)} A58 58 0 0 1 ${pointAt(58, halfSweep)}`);
        this.maxRpm = maxRpm;
      }
      const model = car.modelId === 'sprint' || count === 4 ? 'SPRINT RS' : 'APEX GT';
      if (model !== this.model) {
        this.parts.model.textContent = model;
        this.parts.stripe.setAttribute('fill', model === 'SPRINT RS' ? '#7cccc3' : '#df9a54');
        this.model = model;
      }
      const gear = Object.hasOwn(this.positions, car.gear) ? car.gear : 0;
      const now = performance.now();
      if (gear !== this.gear) {
        this.shift(this.positions[gear], now);
        const label = gear < 0 ? 'R' : gear === 0 ? 'N' : gear;
        this.parts.engaged.textContent = label;
        this.parts['gear-value'].textContent = label;
        this.gear = gear;
      }
      if (this.plate.length) this.moveLever(now);
      const speed = Math.max(0, Math.round(Math.abs(car.kmh || 0)));
      const rpm = Math.max(0, car.rpm || 0);
      const steer = Math.round(Math.max(-1, Math.min(1, car.steer || 0)) * 210);
      if (steer !== this.steer) {
        this.parts.wheel.setAttribute('transform', `rotate(${steer})`);
        this.steer = steer;
      }
      if (speed !== this.speed) {
        this.parts['speed-value'].textContent = speed;
        this.parts['speed-needle'].setAttribute('transform', `rotate(${halfSweep * (Math.min(speed / 240, 1) * 2 - 1)})`);
        this.speed = speed;
      }
      const indicatedRpm = Math.round(rpm / 25) * 25;
      if (indicatedRpm !== this.rpm) {
        this.parts['tach-value'].textContent = indicatedRpm;
        this.parts['tach-needle'].setAttribute('transform', `rotate(${halfSweep * (Math.min(rpm / 8000, 1) * 2 - 1)})`);
        this.rpm = indicatedRpm;
      }
      const transmission = car.manual ? 'MANUAL' : 'AUTO';
      if (this.transmission !== transmission) {
        this.parts.transmission.textContent = transmission;
        this.transmission = transmission;
      }
    }

    destroy() {
      this.observer.disconnect();
      this.svg.remove();
      this.container.classList.remove('stuntex-cockpit');
    }
  }

  window.StuntExCockpit = StuntExCockpit;
})();
