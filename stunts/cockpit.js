'use strict';

(function cockpitModule() {
  const tau = Math.PI * 2;
  const halfSweep = 132;
  let instanceCount = 0;

  const gradients = `
    <linearGradient id="cp-trim" x1="0" x2="0" y2="1">
      <stop stop-color="#fff5d0"/><stop offset=".07" stop-color="var(--shell-light)"/>
      <stop offset=".44" stop-color="var(--shell)"/><stop offset="1" stop-color="var(--shell-shadow)"/>
    </linearGradient>
    <linearGradient id="cp-lip" x2="0" y2="1">
      <stop stop-color="#a59580"/><stop offset=".04" stop-color="#756f67"/>
      <stop offset=".38" stop-color="#393d3f"/><stop offset=".8" stop-color="#202529"/><stop offset="1" stop-color="#121719"/>
    </linearGradient>
    <linearGradient id="cp-panel" x2="0" y2="1">
      <stop stop-color="#303438"/><stop offset=".32" stop-color="#252b30"/><stop offset=".81" stop-color="#11171d"/>
      <stop offset=".88" stop-color="#080c0f"/><stop offset="1" stop-color="#14191c"/>
    </linearGradient>
    <linearGradient id="cp-satin" x2=".12" y2="1">
      <stop stop-color="#a39b88"/><stop offset=".08" stop-color="#696964"/><stop offset=".28" stop-color="#43494c"/>
      <stop offset=".75" stop-color="#25282a"/><stop offset=".89" stop-color="#181c1d"/><stop offset="1" stop-color="#090e11"/>
    </linearGradient>
    <linearGradient id="cp-sheen" x2=".24" y2="1">
      <stop stop-color="#eed9bd" stop-opacity=".25"/><stop offset=".48" stop-color="#d5e5ee" stop-opacity=".015"/>
      <stop offset=".55" stop-color="#051b27" stop-opacity=".08"/><stop offset="1" stop-color="#07111a" stop-opacity=".4"/>
    </linearGradient>
    <pattern id="cp-weave" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-39)">
      <path d="M0 0h6v6H0zM6 6h6v6H6z" fill="#9ea195" opacity=".09"/>
      <path d="M0 1h6m-6 2h6m-6 2h6M6 7h6m-6 2h6m-6 2h6" stroke="#131617" stroke-width=".75" opacity=".5"/>
    </pattern>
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
    <linearGradient id="cp-saddle" x1=".09" x2=".21" y2="1">
      <stop stop-color="#e0af78"/><stop offset=".11" stop-color="#af6738"/><stop offset=".36" stop-color="#894729"/>
      <stop offset=".73" stop-color="#562c20"/><stop offset=".93" stop-color="#743d26"/><stop offset="1" stop-color="#311c15"/>
    </linearGradient>
    <linearGradient id="cp-brass" x1=".1" x2=".8" y2="1">
      <stop stop-color="#fff3c9"/><stop offset=".2" stop-color="#936635"/><stop offset=".51" stop-color="#edd3a1"/>
      <stop offset=".79" stop-color="#a8693b"/><stop offset="1" stop-color="#ffe2ac"/>
    </linearGradient>
    <linearGradient id="cp-leather" x1=".15" x2=".8" y2="1">
      <stop stop-color="#646765"/><stop offset=".16" stop-color="#353d3e"/><stop offset=".46" stop-color="#161d20"/>
      <stop offset=".75" stop-color="#343b3c"/><stop offset="1" stop-color="#101619"/>
    </linearGradient>
    <radialGradient id="cp-ball" cx=".32" cy=".2" r=".83">
      <stop stop-color="#eae6d6"/><stop offset=".14" stop-color="#a7adaa"/><stop offset=".44" stop-color="#687677"/>
      <stop offset=".59" stop-color="#3a474a"/><stop offset=".83" stop-color="#1a2529"/><stop offset="1" stop-color="#4a5555"/>
    </radialGradient>
    <linearGradient id="cp-suede" x1="0" x2=".95" y1=".14" y2=".37">
      <stop stop-color="#181c20"/><stop offset=".22" stop-color="#41474d"/><stop offset=".64" stop-color="#262d34"/>
      <stop offset=".86" stop-color="#171d25"/><stop offset="1" stop-color="#080f18"/>
    </linearGradient>
    <linearGradient id="cp-cloth" x1=".2" x2=".8" y1="0" y2="1">
      <stop stop-color="#eee9dc"/><stop offset=".5" stop-color="#a8acad"/><stop offset="1" stop-color="#555f68"/>
    </linearGradient>
    <pattern id="cp-grain" width="7" height="6" patternUnits="userSpaceOnUse">
      <path d="M.6 1.8l1.5-.3m1.7 2.4l1.2-.5m1.2 2l1-.3" fill="none" stroke="#cfcec0" stroke-opacity=".14" stroke-width=".65"/>
      <path d="M1 3.9l1.6-.4M4 .6l1.2-.3" stroke="#0c1214" stroke-opacity=".28" stroke-width=".9"/>
    </pattern>`;

  function pointAt(radius, degrees) {
    const angle = degrees / 360 * tau;
    return `${(Math.sin(angle) * radius).toFixed(2)} ${(-Math.cos(angle) * radius).toFixed(2)}`;
  }

  function gauge(kind, model, rpmLimit) {
    const isTach = kind === 'tach';
    const rally = model === 'rally', roadster = model === 'roadster', muscle = model === 'muscle';
    const light = model === 'sprint' || roadster || rally;
    const face = roadster ? '#f6dfb4' : rally ? '#ebf1f5' : light ? '#e9e9cf' : muscle ? '#1e1814' : 'url(#cp-face)';
    const ink = rally ? '#10325f' : light ? '#122526' : muscle ? '#ffd389' : '#fff1cb';
    const needle = rally ? '#0d52ae' : light ? '#bb2d12' : muscle ? '#ff9525' : '#ff7448';
    const divisions = isTach ? 8 : 12;
    const steps = divisions * 4;
    let scale = '';
    for (let i = 0; i <= steps; i++) {
      const angle = -halfSweep + 2 * halfSweep * i / steps;
      const major = i % 4 === 0;
      const color = isTach && i * 250 >= rpmLimit ? (light ? '#b5271f' : '#ff795e')
        : light || major ? ink : '#a2a9a2';
      scale += `<path d="M${pointAt(major ? 48 : 53, angle)} L${pointAt(57, angle)}" stroke="${color}" stroke-width="${major ? 2.6 : 1.3}"/>`;
      if (major && (isTach || i % 8 === 0)) {
        const [x, y] = pointAt(38, angle).split(' ');
        scale += `<text x="${x}" y="${y}" dy=".35em" fill="${color}">${isTach ? i / 4 : i * 5}</text>`;
      }
    }
    return `<circle cy="3" r="68" fill="#060a0c"/>
      <circle r="65.5" fill="url(#cp-${roadster ? 'brass' : 'chrome'})"/><circle r="62.6" fill="#081014"/>
      <circle r="59.5" fill="${face}" stroke="${muscle ? '#f5ae50' : '#4f5958'}" stroke-width="1.2"/>
      <g font-size="${isTach ? 12 : 10.8}" font-weight="700" text-anchor="middle">${scale}</g>
      ${isTach ? '<path data-part="redline" fill="none" stroke="#ff694f" stroke-width="3.5"/>' : ''}
      <text y="20" font-size="7.5" font-weight="650" fill="${light ? '#304946' : '#c2c8bc'}" text-anchor="middle" letter-spacing=".8">${isTach ? '×1000 / MIN' : 'KM/H'}</text>
      ${isTach ? '<rect x="-20" y="26" width="40" height="16" fill="#050c0f" stroke="#445459"/><text data-part="tach-value" y="38" fill="#f3c383" font-size="12" font-family="Consolas,monospace" text-anchor="middle"></text>' :
        '<path d="M-16 32h32M-12 36h24" stroke="var(--shell-light)" stroke-width="2.1"/>'}
      <g data-part="${kind}-needle">
        <path d="M-.8-53L2.4-8l1.8 16-6.7.8L-2.2-8z" fill="#0a1013" opacity=".8" transform="translate(1.3 1.8)"/>
        <path d="M-.85-53L2.2-10l.9 18H-3l1-18z" fill="${needle}"/>
        <path d="M-.65-52l.9 39" stroke="#ffda91" stroke-width="1"/>
      </g>
      <circle r="6" fill="url(#cp-chrome)"/><circle r="3.9" fill="#11161b"/>
      <circle r="59" fill="url(#cp-sheen)"/>
      <path d="M-51 -23A56 56 0 0 1 36 -43" fill="none" stroke="#fff" opacity=".16" stroke-width="1.5"/>`;
  }

  function turboCluster() {
    // One segment per 250 RPM. The driver can read the full range even
    // when the lower edge of the display sits behind the steering wheel.
    const bars = Array.from({ length: 32 }, (_, i) => {
      const x = -192 + i * 12, h = 9 + i * .72;
      const tone = i < 16 ? '#71e6ff' : i < 26 ? '#b798ff' : i < 30 ? '#ffb349' : '#ff435e';
      return `<path d="M${x} 82l3 -${h}h9l-3 ${h}z" fill="${tone}"/>`;
    }).join('');
    const scale = Array.from({ length: 9 }, (_, i) => `<text x="${-192 + i*48}" y="48">${i}</text>`).join('');
    return `<path d="M-265 204l13-132 44-56h416l44 56 13 132-28 25h-474z" fill="url(#cp-cap)" stroke="#090d14" stroke-width="5"/>
      <path d="M-248 194l12-120 36-45h400l36 45 12 120z" fill="#0c0e1a" stroke="#1b1630" stroke-width="9"/>
      <path d="M-244 174l10-98 33-44h402l33 44 10 98" fill="none" stroke="var(--shell-light)" stroke-width="2.8"/>
      <g text-anchor="middle" font-family="Consolas,monospace" font-weight="800">
        <g fill="#c6bcf7" font-size="15">${scale}</g>
        <g data-part="lights">${bars}</g>
        <path d="M-204 90h408M-91 102v61m173 0v-61" stroke="#4d4266" stroke-width="2"/>
        <text data-part="tach-value" x="-149" y="130" font-size="32" fill="#8feaff"></text>
        <text x="-149" y="153" font-size="15" letter-spacing="3" fill="#aaa0c4">RPM</text>
        <text data-part="speed-value" x="-6" y="141" font-size="65" fill="#eaf9ff"></text>
        <text x="-6" y="159" fill="#c6bcf7" font-size="15" letter-spacing="3">KM/H</text>
        <text data-part="gear" x="146" y="141" font-size="60" fill="var(--lamp)"></text>
        <text data-part="drive" x="146" y="161" font-size="14" fill="#c6bcf7"></text>
      </g>
      <path d="M-237 119l4-45 30-42h406l11 15z" fill="#d0d6ff" opacity=".055"/>`;
  }

  function cluster(model, rpmLimit) {
    if (model === 'turbo') return turboCluster();
    const rally = model === 'rally', roadster = model === 'roadster', muscle = model === 'muscle';
    const sprint = model === 'sprint';
    // The digital readout stays above the wheel rim throughout the steering arc.
    const leds = Array.from({ length: 10 }, (_, index) =>
      `<rect x="${index * 12 - 58}" y="55" width="9" height="7" rx="1.7" fill="${index < 5 ? '#8ee3ae' : index < 8 ? '#ffbd58' : '#ff6952'}"/>`
    ).join('');
    const hood = rally ? `
      <path d="M-263 219l12-172 24-23h454l24 23 12 172z" fill="url(#cp-panel)" stroke="#080f18" stroke-width="6"/>
      <path d="M-256 209l10-159 21-20h450l21 20 10 159z" fill="url(#cp-weave)" stroke="var(--shell)" stroke-width="5"/>
      <path d="M-219 39h390l-9 10h-381zm400 0h19l-9 10h-19z" fill="#e3edf4"/>
      <path d="M209 39h15l-9 10h-15z" fill="#ef5532"/>
      ${[-233,233].map(x => `<circle cx="${x}" cy="60" r="6" fill="url(#cp-metal)"/><path d="M${x-3} 57l6 6" stroke="#2b3843" stroke-width="2"/>`).join('')}` : muscle ? `
      <path d="M-264 215l14-138q6-45 52-45h396q46 0 52 45l14 138Z" fill="url(#cp-chrome)" stroke="#12151a" stroke-width="7"/>
      <path d="M-253 209l14-130q5-36 46-36h386q41 0 46 36l14 130Z" fill="#211e1a" stroke="#05080b" stroke-width="5"/>
      <path d="M-231 108h462m-462 5h462m-462 5h462m-462 5h462m-462 5h462" stroke="#b87738" stroke-width="2"/>
      <path d="M-224 180l-1-44a78 78 0 0 1 156 0v45m140 0v-45a78 78 0 0 1 156 0v44" fill="none" stroke="#cf8141" stroke-width="3"/>` : roadster ? `
      <path d="M-253 218q-6-179 109-179q70 0 86 31q58-54 116 0q16-31 86-31 115 0 109 179" fill="url(#cp-saddle)" stroke="#301d14" stroke-width="6"/>
      <path d="M-239 216q-7-163 95-163q70 0 85 34q59-65 118 0q15-34 85-34 102 0 95 163" fill="none" stroke="#eec794" stroke-dasharray="6 4" stroke-width="2.2"/>
      <rect x="-68" y="48" width="136" height="123" rx="14" fill="#2c1f17" stroke="url(#cp-brass)" stroke-width="5"/>` : sprint ? `
      <path d="M-263 217L-243 42Q-242 16-217 16H217Q242 16 243 42L263 217Z" fill="url(#cp-cap)" stroke="#131a1c" stroke-width="5"/>
      <path d="M-260 213L-238 52Q-237 31-218 31H218Q237 31 238 52L260 213Z" fill="url(#cp-grain)"/>
      <path d="M-249 216L-233 57Q-232 39-212 39H212Q232 39 233 57L249 216Z" fill="url(#cp-panel)" stroke="#10161a" stroke-width="7"/>
      <path d="M-236 154l10-98q1-9 12-9h428q11 0 12 9l10 98" fill="none" stroke="#76bfaa" stroke-width="2.1"/>
      <rect x="-237" y="215" width="474" height="9" fill="#0a1013"/>` :
      `<path d="M-264 205L-240 72Q-236 43-212 33Q-149 4 0 4T212 33Q236 43 240 72L264 205L239 235H-239Z" fill="#0c1012" stroke="#0a0c0e" stroke-width="6"/>
      <path d="M-261 194L-237 72Q-232 45-210 35Q-149 6 0 6T210 35Q232 45 237 72L261 194L242 206L211 93Q201 65 177 61Q65 42 0 42T-177 61Q-201 65-211 93L-242 206Z" fill="url(#cp-lip)"/>
      <path d="M-251 185L-229 80Q-224 54-208 47Q-151 19 0 19T208 47Q224 54 229 80L251 185" stroke="#d4b28b" stroke-opacity=".62" stroke-width="1.8" stroke-dasharray="6 5" fill="none"/>
      <path d="M-245 198L-213 80Q-210 64-191 59Q-131 39 0 39T191 59Q210 64 213 80L245 198L227 226H-227Z" fill="url(#cp-panel)" stroke="#090b0d" stroke-width="4"/>`;
    return hood + `
      <g transform="translate(${rally ? 147 : -147} 136) scale(1.13)">${gauge('speed', model, rpmLimit)}</g>
      <g transform="translate(${rally ? -147 : 147} 136) scale(1.13)">${gauge('tach', model, rpmLimit)}</g>
      <g data-part="lights">${leds}</g>
      <rect x="-66" y="70" width="132" height="91" rx="6" fill="#080d10" stroke="#485153" stroke-width="2"/>
      <rect x="-62" y="74" width="124" height="83" rx="4" fill="#0f1717" stroke="#242626"/>
      <g font-family="Consolas,monospace" text-anchor="middle" font-weight="bold">
        <text data-part="speed-value" x="-20" y="124" font-size="51" letter-spacing="-3" fill="${sprint ? '#90ffd6' : rally ? '#bce6ff' : muscle ? '#ffbd6b' : '#fff5d5'}"></text>
        <text x="-18" y="147" font-size="15" letter-spacing="2" fill="#bec6b6">KM/H</text>
        <path d="M24 89v54" stroke="#465452" stroke-width="2"/>
        <text data-part="gear" x="43" y="124" font-size="44" fill="#ffc365"></text>
        <text data-part="drive" x="43" y="145" font-size="15" fill="#bec6b6"></text>
      </g>
      <path d="M-60 76H60V91L-60 98Z" fill="#fff8d3" opacity=".04"/>`;
  }

  function wheel(model) {
    const rim = model === 'roadster' ? 'saddle' : 'leather';
    // The spoke openings reveal the binnacle behind the turning wheel.
    return `<g stroke-linejoin="round">
      <circle r="120" fill="none" stroke="#10171a" stroke-width="27"/>
      <circle r="120" fill="none" stroke="url(#cp-${rim})" stroke-width="23"/>
      <circle r="120" fill="none" stroke="url(#cp-grain)" stroke-width="22"/>
      <circle r="129.7" fill="none" stroke="#96998f" opacity=".35" stroke-width="1.5"/>
      <circle r="110.4" fill="none" stroke="#b09b7d" stroke-width="1.5" stroke-dasharray="3.4 4.2" opacity=".74"/>
      <path d="M-112-23l78 13q20-10 34-10t34 10l78-13-1 18L41 20Q25 30 18 47l-8 66H-9l-10-66Q-26 28-42 20l-68-25z" fill="#151d20" stroke="#10161a" stroke-width="5"/>
      <path d="M-112-23l79 15q14-8 33-9t33 9l79-15-2 14L37 15Q19 27 13 45l-6 68H-6l-9-67Q-23 27-40 13l-71-21z" fill="url(#cp-chrome)" stroke="#747975"/>
      <g fill="#172024" stroke="#989d95" stroke-width="1.1">
        <path d="M-91-12l39 9-6 4-34-8zM91-12L52-3l6 4 34-8z"/>
        <path d="M-4 49q4-6 8 0l-2 44h-3z"/>
      </g>
      <rect x="-40" y="-25" width="80" height="59" rx="22" fill="url(#cp-${rim})" stroke="#131a1c" stroke-width="3"/>
      <rect x="-36" y="-21" width="72" height="51" rx="20" fill="url(#cp-grain)" stroke="#91958a" stroke-opacity=".31"/>
      <path d="M-13 7L-3-9h6L-7 7zm14 0L8-4l5 8-2 3z" fill="#d2c49f"/>
      <text data-part="model" y="21" fill="#f3ead5" font-size="7.5" font-weight="700" letter-spacing="1" text-anchor="middle"></text>
      <path data-part="stripe" d="M-6.2-131q6.2-.4 12.4 0l-.9 21q-5.3-.4-10.6 0z" stroke="#362f29" stroke-width="1.2"/>
    </g>`;
  }

  // The thumb wraps around the inside of the rim. The outer fingers and
  // wrist are mirrored for the other hand, with sleeves extending off screen.
  function glove(side) {
    return `<g transform="scale(${side} 1)" stroke-linejoin="round">
      <path d="M-25 43l18-14 40-5 109 231-106 25-37-141Z" fill="url(#cp-suede)" stroke="#0a0f17" stroke-width="4"/>
      <path d="M17 66l86 178-49 14L4 69Z" fill="var(--shell)"/>
      <path d="M0 65l51 192" stroke="#f8efdb" stroke-width="5"/>
      <path d="M-22 35q-7-10-10-24l-10-20q-6-12 0-17 6-5 14 2l8 5-2-9q-5-13 9-14l10 1q8-2 17 2 10 2 14 11 8 7 11 17l-3 32q0 12-9 24l-11 12-27-1z" fill="url(#cp-suede)" stroke="#0b1017" stroke-width="3"/>
      <path d="M-29 9l-12-19q-6-12 1-14 5-2 12 5l13 8 8 17-11 13z" fill="url(#cp-cloth)" stroke="#0d1317" stroke-width="1.8"/>
      <path d="M-37-23l7 6-8 9-5-10z" fill="var(--shell)"/>
      <g stroke="#11161b" stroke-width="2">
        <path d="M-20-26q-5-16 7-16l12 1 4 25-18 2z" fill="url(#cp-cloth)"/>
        <path d="M-3-41q11-3 16 3l6 22-16 1z" fill="url(#cp-cloth)"/>
        <path d="M13-38q10 0 15 11l4 14-13 1z" fill="url(#cp-cloth)"/>
        <path d="M28-28q11 6 11 18l-7 4z" fill="#87919a"/>
      </g>
      <path d="M-20-26l17-4 18 2 13 6" fill="none" stroke="#3b4146" stroke-width="2.6"/>
      <path d="M-15-9q10-8 25-5l19 9 2 12-8 17-20 8-19-24z" fill="var(--shell)" stroke="#070d12" stroke-width="2.6"/>
      <path d="M-13-7q13-9 26-4l14 7-3 6-18-1-11 6z" fill="var(--shell-light)" opacity=".8"/>
      <path d="M-3 15L5 2h6L3 15zm10 0L14 4l5 8-2 3z" fill="#fff7df"/>
      <path d="M-17 1l17 32 19 3 12-12" fill="none" stroke="#a2a3a1" stroke-width="1.5" stroke-dasharray="3 3"/>
      <path d="M-19 38l50-10 11 23-58 17z" fill="url(#cp-suede)" stroke="#0d1319" stroke-width="3"/>
      <path d="M-16 40l45-9m-42 33l52-15" stroke="#737b82" stroke-width="1.6"/>
      <path d="M-13 45l42-10 4 10-42 13z" fill="var(--shell)"/>
      <path d="M-6 44l4 11m3-13 4 11" stroke="#f6f3e7" stroke-width="3"/>
    </g>`;
  }

  function selector(model, manual, count) {
    const sprint = model === 'sprint' || model === 'rally' || model === 'muscle';
    const leather = model === 'roadster' ? 'saddle' : 'leather';
    const knob = model === 'roadster' ? 'brass' : sprint ? 'leather' : 'ball';
    // A stitched surround encloses the shifter boot or the machined open gate.
    const shell = sprint ? 'M-117 108l12-181q1-25 23-25H82q23 0 24 25l12 181Z'
      : 'M-133 110l23-168q5-35 45-44q65-13 130 0q40 9 45 44l23 168Z';
    const surround = `
      <path d="${shell}" fill="url(#cp-${leather})" stroke="#0d1315" stroke-width="5"/>
      <path d="${shell}" fill="url(#cp-grain)"/>
      <path d="${shell}" transform="scale(.95 .91)" stroke="var(--shell-light)" stroke-width="1.7" stroke-dasharray="5 4" opacity=".8" fill="none"/>
      <path d="${shell}" transform="scale(.84 .8)" fill="url(#cp-chrome)" stroke="#080b0f" stroke-width="5"/>
      <path d="${shell}" transform="scale(.807 .76)" fill="url(#cp-panel)" stroke="#111a1d" stroke-width="3"/>`;
    const indicator = `
      <rect x="-55" y="58" width="110" height="23" rx="4" fill="#081214" stroke="#667372" stroke-width="1.5"/>
      <g text-anchor="middle" font-weight="800">
        <text data-part="transmission" x="-14" y="74" fill="#d2e0d6" font-size="12" letter-spacing="1.4"></text>
        <text data-part="gear-value" x="35" y="76" fill="var(--lamp)" font-size="19"></text>
      </g>`;
    if (!manual) {
      // Only offer the positions used by the simulation: reverse, neutral and drive.
      return surround + `
        <rect x="-71" y="-62" width="142" height="114" rx="12" fill="url(#cp-weave)" stroke="#0f171b" stroke-width="3"/>
        <rect x="-8" y="-59" width="51" height="106" rx="15" fill="url(#cp-chrome)"/>
        <rect x="-4" y="-56" width="43" height="100" rx="13" fill="#0a1115"/>
        <path d="M7-53v96m20-96v96" stroke="#3b4549" stroke-width="2.4"/>
        <path d="M16-46v83" stroke="#667172" stroke-width="10" stroke-linecap="round"/>
        <path d="M16-46v83" stroke="#090e11" stroke-width="6" stroke-linecap="round"/>
        <g data-part="ratios">${Array.from({ length: count }, (_, i) =>
          `<rect x="57" y="${29 - i * 17}" width="8" height="11" rx="1.8" fill="var(--lamp)" opacity=".2"/>`).join('')}</g>
        <g data-part="gate-labels" font-size="23" font-weight="850" text-anchor="middle" fill="#a2aaa8">
          <text x="-41" y="-32">R</text><text x="-41" y="2">N</text><text x="-41" y="36">D</text>
        </g>
        <g data-part="lever">
          <circle cx="-41" r="15" stroke="var(--lamp)" fill="#151d20" stroke-width="2"/>
          <text data-part="engaged" x="-41" y="8" text-anchor="middle" font-weight="800" font-size="23" fill="var(--lamp)"></text>
          <ellipse cx="22" cy="5" rx="34" ry="12" fill="#000" opacity=".55"/>
          <rect x="6" y="-35" width="21" height="39" rx="7" fill="url(#cp-chrome)" stroke="#090d0d" stroke-width="2"/>
          <rect x="-18" y="-52" width="73" height="39" rx="${sprint ? 9 : 18}" fill="url(#cp-${leather})" stroke="#0b1014" stroke-width="3"/>
          <rect x="-13" y="-48" width="62" height="30" rx="11" fill="url(#cp-grain)"/>
          <path d="M-10-40h51" stroke="#8b928d" stroke-width="2.7"/>
          <path d="M-9-24h52" stroke="var(--shell-light)" stroke-dasharray="4 3" stroke-width="1.5"/>
          <rect x="40" y="-43" width="19" height="20" rx="6" fill="url(#cp-metal)" stroke="#131c20" stroke-width="2"/>
        </g>` + indicator;
    }
    const boot = model === 'turbo' ? `
      <path d="M-82-52l14-16H68l14 16v90L68 55H-68l-14-17Z" fill="url(#cp-metal)" stroke="#1b172f" stroke-width="5"/>
      <path d="M-74-50l11-11H63l11 11v85L63 47H-63l-11-12Z" fill="#201b31" stroke="var(--shell-light)" stroke-width="2"/>
      <path d="M-68-42v68m136 0v-68" stroke="var(--lamp)" stroke-width="3"/>` : sprint ? `
      <rect x="-79" y="-68" width="158" height="121" rx="21" fill="url(#cp-dash)" stroke="#0d1218" stroke-width="3"/>
      ${[1, .84, .68, .52, .36].map(s => `
        <rect transform="scale(${s})" x="-74" y="-50" width="148" height="96" rx="21" fill="url(#cp-leather)" stroke="#080a0b" stroke-width="5"/>`).join('')}` : `
      <ellipse cx="0" cy="-6" rx="91" ry="68" fill="url(#cp-chrome)" stroke="#0b1013" stroke-width="3"/>
      <ellipse cx="0" cy="-6" rx="85" ry="63" fill="url(#cp-face)" stroke="#1c2528" stroke-width="2"/>
      <ellipse cx="0" cy="-6" rx="84" ry="62" fill="url(#cp-weave)"/>
      ${[-75,75].map(x => `<circle cx="${x}" r="5" fill="url(#cp-metal)"/><path d="M${x-2} 2l4-4" stroke="#3c4447" stroke-width="2"/>`).join('')}`;
    return surround + boot + `
      <g stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path data-part="gate-bevel" stroke="#080c0f" stroke-width="21" transform="translate(0 2)"/>
        <path data-part="gate-cut" stroke="${sprint ? '#899895' : 'url(#cp-metal)'}" stroke-width="17"/>
        <path data-part="gate-hole" stroke="#090f12" stroke-width="10"/>
      </g>
      <g data-part="gate-labels" fill="#fff5da" text-anchor="middle" font-size="17" font-weight="800" stroke="#151c1c" stroke-width="3" paint-order="stroke"></g>
      ${indicator}
      <g data-part="lever">
        <ellipse cx="10" cy="5" rx="24" ry="9" fill="#030707" opacity=".68"/>
        <path d="M-5 0l-7-39 14-1 4 39q0 7-11 1" fill="url(#cp-chrome)" stroke="#3a4745" stroke-width="1.5"/>
        <path d="M-5-3l-5-34" stroke="#ddd8cd" stroke-width="2.4"/>
        <path d="M-14-35h20v13q-9 5-18 2z" fill="#10191b" stroke="#5d6668"/>
        ${model === 'muscle' ? '<rect x="-44" y="-60" width="78" height="36" rx="11" fill="url(#cp-chrome)" stroke="#0d1218" stroke-width="3"/>' :
          `<ellipse cx="-5" cy="-41" rx="24" ry="23" fill="url(#cp-${knob})" stroke="#0a1216" stroke-width="2.5"/>`}
        <path d="M-24-48q6-15 24-12" fill="none" stroke="#fff9de" opacity=".67" stroke-width="2"/>
        <path d="M-22-29q15 14 33 0" fill="none" stroke="#ede9d5" opacity=".49" stroke-width="1.7"/>
        <ellipse cx="-5" cy="-43" rx="14.8" ry="13.8" fill="#122026" stroke="var(--shell-light)" stroke-width="1.8"/>
        <text data-part="engaged" x="-5" y="-36" fill="#fff4d5" text-anchor="middle" font-size="19" font-weight="800"></text>
      </g>`;
  }

  function prototypeDash() {
    // The closed prototype needs a sill behind the wheel. The single-seater
    // instead shows the actual nose and front suspension from its 3D model.
    const side = sign => `<g transform="scale(${sign} 1)">
      <path d="M296 106l62-24 220-12 77 19h4000v59H307Z" fill="#ede9df" stroke="#1b2024" stroke-width="4"/>
      <path d="M331 106l33-14 208-11 38 11-232 10-29 12z" fill="var(--shell)"/>
      <path d="M304 129l82-17 193-10 84 19h4000v185H303Z" fill="url(#cp-panel)" stroke="#0a0c0f" stroke-width="5"/>
      <path d="M304 129l82-17 193-10 84 19h4000v185H303Z" fill="url(#cp-weave)"/>
      <path d="M326 181l72-28 176-7 74 21h4400" fill="none" stroke="#59646a" stroke-width="3"/>
      <path d="M342 177l62-17 166-6 69 20h4400" fill="none" stroke="var(--shell)" stroke-width="6"/>
      <g transform="translate(472 217) skewX(9)">${vent(false)}</g>
      <path d="M342 271l225-11 97 12h4400" stroke="#03070b" stroke-width="6" fill="none"/>
      ${[337,605].map(x => `<circle cx="${x}" cy="216" r="7" fill="url(#cp-metal)" stroke="#0c1012" stroke-width="2"/><path d="M${x-4} 216h8" stroke="#2b3843" stroke-width="3"/>`).join('')}
    </g>`;
    return `<g data-part="prototype-dash">
      <path d="M-396 307L-332 106Q0 62 332 106L396 307Z" fill="url(#cp-dash)" stroke="#0e1417" stroke-width="6"/>
      <path d="M-375 307L-323 122Q0 78 323 122L375 307Z" fill="url(#cp-weave)"/>
      ${side(-1)}${side(1)}
    </g>`;
  }

  function raceWheel() {
    const side = sign => `
      <g transform="scale(${sign} 1)">
        <g data-part="${sign > 0 ? 'up' : 'down'}-paddle">
          <path d="M142-70l13-63q3-15 17-17l35-5q12-1 16 11l10 46-22 66z" fill="url(#cp-metal)" stroke="#0a1116" stroke-width="5"/>
          <path d="M161-117l5-25 46-6 7 28-14 40-47-7z" fill="currentColor"/>
          <path d="M177-132h24${sign > 0 ? 'm-12-12v24' : ''}" stroke="#fff1d2" stroke-width="6" stroke-linecap="round"/>
        </g>
        <path d="M82-88l130-21q52-3 64 40q20 86-7 144q-9 24-37 25l-153-14 5-30 128 9q20-6 20-58l-9-67q-5-17-24-11l-100 27z" fill="url(#cp-chrome)" stroke="#090f12" stroke-width="7"/>
        <path d="M215-108q63-4 68 64q14 80-16 130q-15 21-55 12l-6-38 17-9q13-19 6-37l-17-21-3-39 24-17-18-8z" fill="url(#cp-leather)" stroke="#0b1014" stroke-width="5"/>
        <path d="M215-108q63-4 68 64q14 80-16 130q-15 21-55 12l-6-38 17-9q13-19 6-37l-17-21-3-39 24-17-18-8z" fill="url(#cp-grain)"/>
        <path d="M244-89q25 12 27 66t-24 104" fill="none" stroke="#a3a190" stroke-width="2.8" stroke-dasharray="6 4"/>
        <path d="M143-101l61-6 7 38-27 21 3 81 30 23-10 38-76-5z" fill="url(#cp-panel)" stroke="#131a1c" stroke-width="4"/>
        ${['#ec4d42','#ffd55e','#2a85ee'].map((color,index) => `
          <g transform="translate(${index ? 158 : 184} ${index ? index * 36 - 82 : -80})">
            <circle r="16" stroke="#6b7679" fill="#080d10" stroke-width="2"/>
            <circle r="12" fill="${color}"/><path d="M-9-3q3-9 13-6" fill="none" stroke="#fffae4" opacity=".8" stroke-width="2.5"/>
          </g>`).join('')}
        <circle cx="158" cy="50" r="24" fill="#0b1217" stroke="#a4bdc2" stroke-width="4" stroke-dasharray="2 5"/>
        <circle cx="158" cy="50" r="18" fill="url(#cp-chrome)"/>
        <path d="M155 65l-2-29 11-2 2 29Z" fill="#242b33" stroke="#11161b" stroke-width="2"/>
        <path d="M158 34l1 11" stroke="#ffcf34" stroke-width="4"/>
      </g>`;
    const leds = Array.from({ length: 14 }, (_, i) =>
      `<circle cx="${i * 17 - 110.5}" cy="-90" r="6.6" fill="${i < 6 ? '#6dff9f' : i < 10 ? '#ffdd37' : '#ff4647'}"/>`
    ).join('');
    return `<g data-part="wheel-mount"><g data-part="wheel">
      <path d="M-118 190l8-139h220l8 139" fill="url(#cp-panel)" stroke="#101822" stroke-width="8"/>
      ${side(-1)}${side(1)}
      <path d="M-157-98l31-18h252l31 18-21 45-7 111-28 39h-202l-28-39-7-111Z" fill="url(#cp-panel)" stroke="#090d12" stroke-width="7"/>
      <path d="M-146-98l24-12h244l24 12-15 40-7 115-27 33H-97l-27-33-7-115Z" fill="url(#cp-weave)" stroke="#606d75" stroke-width="2"/>
      <path d="M-144-100l21-10h246l21 10" fill="none" stroke="var(--lamp)" stroke-width="4"/>
      <g data-part="lights">${leds}</g>
      <rect x="-119" y="-75" width="238" height="138" rx="8" fill="#08101a" stroke="#55616d" stroke-width="4"/>
      <path d="M-112-68h224v22l-224 57Z" fill="#1c2a38"/>
      <path d="M27-66v89m-137 2h220" stroke="#43637d" stroke-width="2.8"/>
      <g font-family="Consolas,monospace" text-anchor="middle" font-weight="800">
        <text data-part="speed-value" x="-43" y="-9" font-size="66" fill="#f3fcff"></text>
        <text x="-41" y="15" font-size="18" letter-spacing="3" fill="#b9d1da">KM/H</text>
        <g data-part="gear-value"><g data-part="engaged"><text data-part="gear" x="71" y="10" font-size="89" fill="#ffdd4e"></text></g></g>
        <text data-part="tach-value" x="-72" y="51" font-size="26" fill="#f2fdfb"></text>
        <text x="-8" y="50" font-size="16" fill="#aac1d2">RPM</text>
        <text data-part="transmission" x="69" y="50" fill="#74d2fe" font-size="20"></text>
      </g>
      <path d="M-105 70h40l7 13h-38zm210 0H65l-7 13H96Z" fill="var(--shell)"/>
      <text data-part="model" y="84" text-anchor="middle" fill="#edeff3" font-style="italic" font-weight="800" font-size="16" letter-spacing="2"></text>
    </g></g>`;
  }

  function vent(sprint) {
    if (sprint) {
      return `<circle r="54" fill="url(#cp-chrome)" stroke="#0a1315" stroke-width="5"/>
        <circle r="47" fill="#081014" stroke="#383f41" stroke-width="4"/>
        <g transform="rotate(-17)">
          ${[-30,-20,-10,0,10,20,30].map(y => {
            const x = Math.sqrt(42 ** 2 - y ** 2);
            return `<path d="M${-x} ${y}H${x}" stroke="#435459" stroke-width="6"/>`;
          }).join('')}
          <path d="M0-41v82" stroke="#596c6e" stroke-width="6"/>
          <rect x="-8" y="-12" width="16" height="24" rx="4" fill="url(#cp-chrome)"/>
        </g>`;
    }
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
      this.prefix = `stuntex-cockpit-${++instanceCount}-`;
      container.classList.add('stuntex-cockpit');
      container.setAttribute('aria-hidden', 'true');
      this.overlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      this.overlay.classList.add('shift-overlay');
      this.overlay.setAttribute('aria-hidden', 'true');
      container.parentElement.querySelector('.dashboard')?.append(this.overlay);
      this.observer = new ResizeObserver(() => this.resize());
      this.observer.observe(container);
      this.observer.observe(container.parentElement);
    }

    configure(model, manual, count) {
      const container = this.container;
      this.model = container.dataset.model = model;
      this.manual = manual;
      const info = window.StuntExCars?.find(car => car.id === model);
      this.sequential = Boolean(this.car?.spec?.sequential || info?.sequential || count === 6);
      this.count = count;
      this.paddle = this.ratioPulse = null;
      const roundVent = model === 'sprint' || model === 'roadster' || model === 'rally';
      this.plate = [];
      this.changed = -Infinity;
      this.gear = this.maxRpm = this.speed = this.rpm = this.steer = this.lit = null;
      this.knob = [0, 0];
      const graphic = `<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" aria-hidden="true">
        <defs>${gradients}</defs>
        ${this.sequential ? (model === 'prototype' ? prototypeDash() : '') + raceWheel() : `
        <path data-part="bonnet" fill="url(#cp-trim)" stroke="#262727" stroke-width="2.4"/>
        <path data-part="lip" fill="url(#cp-lip)" stroke="#111519" stroke-width="3"/>
        <path data-part="shell" fill="url(#cp-${model === 'roadster' ? 'saddle' : 'dash'})" stroke="#070a0c" stroke-width="4"/>
        <path data-part="surface" fill="url(#cp-${model === 'roadster' ? 'saddle' : 'satin'})"/>
        <path data-part="texture" fill="url(#cp-grain)"/>
        <path data-part="seam" fill="none" stroke="#ad9374" stroke-width="1.4" stroke-dasharray="4.3 4.2" opacity=".78"/>
        <path data-part="trim" fill="url(#cp-${model === 'muscle' ? 'chrome' : model === 'roadster' ? 'saddle' : 'panel'})" stroke="#101214" stroke-width="2.5"/>
        <path data-part="weave" fill="url(#cp-weave)"/>
        <path data-part="accent" fill="none" stroke="var(--shell)" stroke-width="3.5"/>
        <g data-part="driver-vent">${vent(roundVent)}</g>
        <g data-part="badge">
          <rect x="-98" y="-19" width="196" height="38" rx="6" fill="url(#cp-chrome)" stroke="#0c1218" stroke-width="3"/>
          <rect x="-94" y="-15" width="188" height="30" rx="4" fill="#12191e"/>
          <path d="M-87 9l8-18h9l-8 18zm14 0l8-18h5l-8 18z" fill="var(--car-accent, var(--lamp))"/>
          <text data-part="badge-label" x="14" y="7" font-size="19" font-weight="800" font-style="italic" text-anchor="middle" fill="#eae7d7" letter-spacing="1"></text>
        </g>
        <g data-part="vent">${vent(roundVent)}</g>
        <g data-part="passenger">
          <path d="M-163-26h322l4 14H-168z" fill="#12171a"/>
          <path d="M-153-22h299M-154-18h300" stroke="#62615b" stroke-width="1.5"/>
          <path d="M-162 9q0-5 5-5h308l12 66h-330z" fill="#1e2528" stroke="#0f1316" stroke-width="3"/>
          <path d="M-40 23h80v10h-80z" fill="#0c1213" stroke="#555552" stroke-width="1.4"/>
          <path d="M-36 24h72" stroke="#b6ae97" stroke-width="1.4"/>
        </g>
        <g data-part="cluster">${cluster(model, this.car?.spec?.maxRpm || 7250)}</g>
        <g data-part="shifter"><g data-part="assembly">${selector(model, manual, count)}</g></g>
        <g data-part="wheel-mount"><g data-part="wheel">${wheel(model)}</g></g>
        <g data-part="left-hand">${glove(-1)}</g><g data-part="right-hand">${glove(1)}</g>`}
      </svg>`;
      container.innerHTML = graphic.replaceAll('cp-', this.prefix);
      this.svg = container.firstElementChild;
      this.parts = {};
      for (const element of this.svg.querySelectorAll('[data-part]')) this.parts[element.dataset.part] = element;
      // Reuse the live geometry. Exterior and replay views always show the
      // same moving mechanism as the cockpit, without a second gear state.
      const source = this.sequential ? this.parts.wheel : this.parts.assembly;
      source.id = this.prefix + 'selector';
      this.overlay.dataset.model = model;
      this.overlay.setAttribute('viewBox', this.sequential ? '-336 -180 672 320' : '-137 -116 274 210');
      // Paint servers inside a display:none cockpit are not available to
      // the exterior SVG. Keep them on the always-mounted instrument overlay.
      this.overlay.innerHTML = `<use href="#${source.id}"/>`;
      this.overlay.prepend(this.svg.querySelector('defs'));
      this.parts.model.textContent = (info?.name ?? ({ formula: 'Vektor F6', sprint: 'Sprint RS' }[model] || 'Apex GT')).toUpperCase();
      for (const element of [container, this.overlay]) {
        if (info) element.style.setProperty('--car-accent', info.accent);
        else element.style.removeProperty('--car-accent');
      }
      this.parts.transmission.textContent = manual ? (this.sequential ? 'SEQ' : 'MANUAL') : 'AUTO';
      if (!this.sequential) {
        this.parts['badge-label'].textContent = this.parts.model.textContent;
        this.parts.stripe.setAttribute('fill', info?.accent || (model === 'sprint' ? '#7cccc3' : '#df9a54'));
        this.parts.drive.textContent = manual ? 'M' : 'A';
        if (manual) this.setGates(count);
      }
      this.resize();
    }

    resize() {
      const { width, height, bottom } = this.container.getBoundingClientRect();
      if (!width || !height || !this.svg) return;
      const w = 300 * width / height;
      this.svg.setAttribute('viewBox', `0 0 ${w} 300`);
      const frame = this.container.parentElement;
      this.screenWidth = width;
      this.screenHeight = frame.clientHeight;
      this.mirrorWidth = this.screenHeight >= 340 && width >= 660
        ? Math.round(Math.min(320, width * .208, this.screenHeight * .42)) : 0;
      if (this.mirror) this.placeMirror();
      if (this.sequential) {
        this.container.classList.remove('map-docked');
        this.parts['prototype-dash']?.setAttribute('transform', `translate(${w / 2} 0) scale(${Math.min(1.09, w * .0015)} 1)`);
        this.parts['wheel-mount'].setAttribute('transform', `translate(${w / 2} 175) scale(${Math.min(1.09, w * .0015)})`);
        return;
      }
      const compact = w < 1050;
      const clusterScale = Math.min(1.13, w * .62 / 525);
      const driver = w * (compact ? .339 : .4);
      const shifter = Math.min(w * .816, driver + 495);
      const shifterScale = Math.min(1.12, w * .36 / 254);
      const hood = `M-8 42Q${w * .035} 21 ${w * .136} 39Q${w * .48} 73 ${w * .81} 42Q${w * .955} 19 ${w + 8} 42`;
      const lip = `M-8 61Q${w * .28} 43 ${w * .53} 63T${w + 8} 53`;
      const topEdge = `M-8 93Q${driver} 57 ${shifter} 84L${w + 8} 72`;
      const seam = `M-8 131Q${driver} 86 ${shifter} 121L${w + 8} 108`;
      const fascia = `M-8 148Q${driver} 112 ${shifter} 144L${w + 8} 136`;
      const depth = `V207Q${shifter} 224 ${driver} 205T-8 221Z`;
      this.parts.bonnet.setAttribute('d', hood + 'V120H-8Z');
      this.parts.lip.setAttribute('d', lip + 'V134H-8Z');
      this.parts.shell.setAttribute('d', topEdge + 'V305H-8Z');
      this.parts.surface.setAttribute('d', topEdge + `V113Q${shifter} 135 ${driver} 114T-8 138Z`);
      this.parts.texture.setAttribute('d', topEdge + 'V305H-8Z');
      this.parts.seam.setAttribute('d', seam);
      this.parts.trim.setAttribute('d', fascia + depth);
      this.parts.weave.setAttribute('d', fascia + depth);
      this.parts.accent.setAttribute('d', fascia);
      this.parts.cluster.setAttribute('transform', `translate(${driver} ${compact ? 24 : 0}) scale(${clusterScale})`);
      this.parts['wheel-mount'].setAttribute('transform', `translate(${driver} 278) scale(${1.34 * clusterScale} .69)`);
      this.parts.shifter.setAttribute('transform', `translate(${shifter} ${298 - shifterScale * 94}) scale(${shifterScale}) skewX(-5)`);
      this.layout = { driver, clusterScale, shifter, shifterScale };
      this.moveHands(this.steer || 0, 0);
      // The route monitor occupies the space to the right of the gearbox when
      // it fits. On portrait screens it stays in the HUD instead.
      const buttons = frame.querySelector('.pedals')?.getBoundingClientRect();
      const pedals = buttons?.width && buttons.top < bottom ? width - buttons.left : 0;
      const available = (w - shifter - 130 * shifterScale) * height / 300 - pedals;
      const routeWidth = Math.min(140, Math.max(88, height * .71));
      const dock = height >= 108 && available > routeWidth + (pedals ? 36 : 64);
      this.container.classList.toggle('map-docked', dock);
      if (dock) {
        frame.style.setProperty('--route-center', `${width - pedals - available + Math.min(available / 2, 170)}px`);
        frame.style.setProperty('--route-size', `${routeWidth}px`);
        frame.style.setProperty('--route-base', `${height * .075}px`);
      }
      const ventX = Math.min(shifter + 239, w - 98);
      this.parts.vent.style.display = !dock && ventX - shifter > 183 ? '' : 'none';
      this.parts.vent.setAttribute('transform', `translate(${ventX} 174) skewX(-5)`);
      const left = this.parts['driver-vent'];
      const leftX = driver - 440 * clusterScale;
      left.style.display = leftX > 79 ? '' : 'none';
      left.setAttribute('transform', `translate(${leftX} 171) skewX(5)`);
      this.parts.badge.style.display = !pedals && leftX > 288 ? '' : 'none';
      this.parts.badge.setAttribute('transform', `translate(${(leftX - 84) / 2} 183)`);
      const glovebox = dock ? available > 260 + height * 1.25 : w - shifter > 425;
      this.parts.passenger.style.display = glovebox ? '' : 'none';
      this.parts.passenger.setAttribute('transform', `translate(${w - 195} 241)`);
    }

    placeMirror() {
      const width = this.mirrorWidth;
      const height = Math.round(width / 4);
      const commands = this.container.parentElement.querySelector('.commands');
      const rightEdge = commands?.getBoundingClientRect().left ?? this.screenWidth;
      const left = Math.round(Math.min(this.screenWidth * .66, rightEdge - width - 18));
      const top = Math.round(this.screenHeight * .027 + 4);
      this.mirror.frame.hidden = !width;
      Object.assign(this.mirror.frame.style, {
        width: width + 'px', height: height + 'px', left: left + 'px', top: top + 'px'
      });
      this.mirror.viewport.set(left, this.screenHeight - top - height, width, height);
      this.mirror.lastUpdate = -Infinity;
    }

    makeMirror() {
      const frame = document.createElement('div');
      frame.className = 'rear-mirror';
      frame.setAttribute('aria-hidden', 'true');
      this.container.after(frame);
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
        frame, target, glass, overlay, lens, rear: new THREE.PerspectiveCamera(26, 4, .1, 6000),
        viewport: new THREE.Vector4(), previous: new THREE.Vector4()
      };
      this.placeMirror();
    }

    drawMirror(renderer, scene, camera, now) {
      if (!this.car || !this.mirrorWidth) return;
      if (!this.mirror) this.makeMirror();
      const m = this.mirror;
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

    setGates(count) {
      const positions = { 0: [0, 0] };
      const labels = [];
      const paths = [];
      const columns = [-43, 0, 43];
      for (let i = 1; i <= count; i++) positions[i] = [columns[Math.floor((i - 1) / 2)], i % 2 ? -27 : 23];
      positions[-1] = [43, 23];
      for (const [gear, [x, y]] of Object.entries(positions)) {
        if (gear === '0') continue;
        paths.push(`M${x} 0v${y}`);
        labels.push(`<text x="${x}" y="${y < 0 ? -41 : 49}">${gear === '-1' ? 'R' : gear}</text>`);
      }
      paths.push(`M${columns[0]} 0H${columns[columns.length - 1]}`);
      for (const part of ['gate-bevel','gate-cut','gate-hole']) this.parts[part].setAttribute('d', paths.join(' '));
      this.parts['gate-labels'].innerHTML = labels.join('');
      this.positions = positions;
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
      this.plate = this.manual ? [[x,y], [x,0], [target[0],0], target] : [[x,y], target];
      this.travel = this.manual ? Math.abs(y) + Math.abs(target[0] - x) + Math.abs(target[1]) : Math.abs(target[1] - y);
      this.shiftStart = now + (this.manual ? 85 : 15);
    }

    moveLever(now) {
      const elapsed = Math.max(0, Math.min(1, (now - this.shiftStart) / 275));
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

    moveHands(steer, reach) {
      if (!this.layout) return;
      const { driver, clusterScale, shifter, shifterScale } = this.layout;
      for (const side of [-1, 1]) {
        const radians = steer * Math.PI / 180 - side * .38;
        let x = driver + side * 120 * Math.cos(radians) * 1.34 * clusterScale;
        let y = 278 + side * 120 * Math.sin(radians) * .69;
        let tilt = steer * .45 - side * 8;
        if (side > 0 && reach) {
          // Meet the right side of the knob as the lever traverses the H.
          const [sx, sy] = this.knob;
          x += (shifter + (sx + 36 - (sy - 41) * .0875) * shifterScale - x) * reach;
          y += (298 + (sy - 123) * shifterScale - y) * reach;
          tilt += (-20 - tilt) * reach;
        }
        const hand = this.parts[side > 0 ? 'right-hand' : 'left-hand'];
        hand.setAttribute('transform', `translate(${x} ${y}) rotate(${tilt}) scale(${clusterScale * .85})`);
      }
      this.reach = reach;
    }

    update(car, seconds = performance.now() / 1000, steering = car.steer) {
      this.car = car;
      const count = Math.max(4, Math.min(6, Math.round(car.spec?.numGears || 5)));
      const model = car.modelId || (count === 6 ? 'formula' : count === 4 ? 'sprint' : 'apex');
      const manual = Boolean(car.manual);
      if (model !== this.model || manual !== this.manual || count !== this.count) this.configure(model, manual, count);
      const maxRpm = car.spec?.maxRpm || 7250;
      if (this.parts.redline && maxRpm !== this.maxRpm) {
        const start = halfSweep * (Math.min(maxRpm / 8000, 1) * 2 - 1);
        this.parts.redline.setAttribute('d', `M${pointAt(58, start)} A58 58 0 0 1 ${pointAt(58, halfSweep)}`);
        this.maxRpm = maxRpm;
      }
      const gear = car.gear >= -1 && car.gear <= count ? car.gear : 0;
      const now = seconds * 1000;
      if (now < this.lastTick) {
        this.gear = null;
        this.changed = -Infinity;
      }
      this.lastTick = now;
      if (gear !== this.gear) {
        if (this.gear !== null) {
          this.changed = now;
          this.fromReach = this.reach || 0;
          this.ratioPulse = !manual;
        }
        const label = gear < 0 ? 'R' : gear === 0 ? 'N' : gear;
        this.parts.gear.textContent = label;
        if (this.sequential) {
          this.paddle = manual && this.gear !== null ? this.parts[gear > this.gear ? 'up-paddle' : 'down-paddle'] : null;
          for (const part of [this.parts['up-paddle'], this.parts['down-paddle']]) {
            part.setAttribute('color', '#192531');
            part.removeAttribute('transform');
          }
        } else {
          const detent = Math.sign(gear);
          if (manual || this.gear === null || Math.sign(this.gear) !== detent) {
            this.shift(manual ? this.positions[gear] : [0, detent * 34 - 6], now);
          }
          this.parts.engaged.textContent = !manual && gear > 0 ? 'D' : label;
          this.parts['gear-value'].textContent = label;
          if (!manual) {
            const ratios = this.parts.ratios.children;
            for (let i = 0; i < ratios.length; i++) ratios[i].setAttribute('opacity', i < gear ? 1 : .2);
          }
        }
        this.gear = gear;
      }
      if (this.plate.length) this.moveLever(now);
      const age = now - this.changed;
      this.overlay.classList.toggle('changing', this.container.hidden && age < 1400);
      if (this.ratioPulse) {
        // The automatic's selector stays in D as the transmission shifts.
        // Roll the ratio digit into place and light its new step instead.
        const pulse = Math.max(0, 1 - age / 420);
        const slide = (pulse ** 2 * (this.sequential ? 14 : 6)).toFixed(2);
        this.parts['gear-value'].setAttribute('transform', `translate(0 ${slide})`);
        if (!this.sequential) this.parts.gear.setAttribute('transform', `translate(0 ${slide})`);
        this.parts.gear.setAttribute('fill', pulse > .35 ? '#ffffff' : this.sequential ? '#ffdd4e' : 'var(--lamp)');
        if (this.parts.ratios) {
          for (const [i, lamp] of Array.from(this.parts.ratios.children).entries()) {
            const active = i === this.gear - 1;
            lamp.setAttribute('width', active ? 8 + pulse * 8 : 8);
            lamp.setAttribute('fill', active && pulse > .35 ? '#fff' : 'var(--lamp)');
          }
        }
        if (!pulse) this.ratioPulse = false;
      }
      if (this.paddle) {
        const travel = Math.max(0, 1 - age / 280);
        this.paddle.setAttribute('transform', `translate(0 ${travel * 14})`);
        this.paddle.setAttribute('color', travel > .25 ? '#cc641e' : '#192531');
        if (!travel) this.paddle = null;
      }
      if (this.container.hidden && (!this.sequential || age >= 1400)) return;
      const speed = Math.max(0, Math.round(Math.abs(car.kmh || 0)));
      const rpm = Math.max(0, car.rpm || 0);
      // The physics already rate-limits the rack. Preserve small high-speed
      // corrections while keeping both wrists within reach at full lock.
      const steer = Math.atan((steering || 0) * 4.5) * (this.sequential ? 15 : 53);
      if (!this.sequential) {
        const start = this.fromReach || 0;
        const t = manual ? Math.max(0, Math.min(1, start + age / 110, (505 - age) / 145)) : 0;
        const reach = t * t * (3 - 2 * t);
        if (reach || this.reach || steer !== this.steer) this.moveHands(steer, reach);
      }
      if (steer !== this.steer) {
        this.parts.wheel.setAttribute('transform', `rotate(${steer})`);
        this.steer = steer;
      }
      if (speed !== this.speed) {
        this.parts['speed-value'].textContent = speed;
        this.parts['speed-needle']?.setAttribute('transform', `rotate(${halfSweep * (Math.min(speed / 240, 1) * 2 - 1)})`);
        this.speed = speed;
      }
      const indicatedRpm = Math.round(rpm / 25) * 25;
      if (indicatedRpm !== this.rpm) {
        this.parts['tach-value'].textContent = indicatedRpm;
        this.parts['tach-needle']?.setAttribute('transform', `rotate(${halfSweep * (Math.min(rpm / 8000, 1) * 2 - 1)})`);
        this.rpm = indicatedRpm;
      }
      const lamps = this.parts.lights.children;
      const fraction = this.model === 'turbo' ? rpm / 8000 : (rpm / maxRpm - .44) * 1.8;
      const revs = Math.min(lamps.length, Math.max(0, Math.round(fraction * lamps.length)));
      if (revs !== this.lit) {
        for (let i = 0; i < lamps.length; i++) lamps[i].setAttribute('opacity', i < revs ? 1 : .16);
        this.lit = revs;
      }
    }

    destroy() {
      this.observer.disconnect();
      if (this.mirror) {
        this.mirror.frame.remove();
        this.mirror.glass.geometry.dispose();
        this.mirror.glass.material.dispose();
        this.mirror.target.dispose();
      }
      this.svg?.remove();
      this.overlay.remove();
      this.container.classList.remove('stuntex-cockpit', 'map-docked');
    }
  }

  window.StuntExCockpit = StuntExCockpit;
})();
