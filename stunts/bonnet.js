'use strict';

// The eye-space bodywork uses metres. Each car has its own nose depth,
// half-width, drop at the leading edge, arch rise and corner cutback.
(function (root) {
  const shells = {
    apex:      [0xe31409, 2.12, .976, .171, .057, .128],
    sprint:    [0x00988f, 1.73, .943, .092, .023, .079],
    rally:     [0xf1f5fa, 1.83, .964, .116, .044, .062],
    muscle:    [0xf26a18, 2.31, .998, .131, .043, .048],
    turbo:     [0x783bcc, 2.16, 1.01, .193, .105, .159],
    roadster:  [0x0b9760, 1.99, .887, .151, .092, .243],
    prototype: [0xf2f0e9, 2.29, 1.02, .218, .148, .185],
  };
  const mix = (a, b, t) => a + (b - a) * t;
  function smooth(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  root.StuntExBonnet = function (model) {
    if (!Object.prototype.hasOwnProperty.call(shells, model)) return null;
    const T = root.THREE, group = new T.Group();
    const [paint, nose, beam, drop, rise, cut] = shells[model];
    const proto = model === 'prototype', turbo = model === 'turbo';
    const muscle = model === 'muscle', open = model === 'roadster';
    const angular = turbo || muscle || model === 'sprint';
    const center = proto ? 0 : open ? .103 : .138;
    group.position.x = center;
    const black = 0x070b12, rubber = 0x12171e, iron = 0x293443;
    const steel = 0x65707d, silver = 0xbec5ce, chrome = 0xe7f5ff;

    // Batched, indexed patches share vertices along their curved surfaces.
    // The paint, mechanical parts and inlays all use one draw call.
    const positions = [], colors = [], indices = [];
    // The wing tops meet the two A-pillars. Terminate them inside the
    // pillar trim so no paint shows through the side windows.
    function vertex([x, y, z], color) {
      const edge = -.668 * z;
      positions.push(Math.max(-edge, Math.min(edge, x + center)) - center, y, z);
      if (Array.isArray(color)) colors.push(...color);
      else colors.push((color >> 16) / 320, ((color >> 8) & 255) / 320, (color & 255) / 317);
    }
    function patch(nx, nz, color, point) {
      const start = positions.length / 3;
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const u = i / nx, t = j / nz;
        const p = point(u, t);
        vertex(p, typeof color === 'function' ? color(p, t) : color);
        if (i && j) {
          const k = start + j * (nx + 1) + i;
          indices.push(k - nx - 2, k - nx - 1, k, k - nx - 2, k, k - 1);
        }
      }
    }

    // t runs from the base of the windscreen to the nose. A low central
    // panel rises towards the wheel arches and rolls over at the shoulders.
    const width = t => beam * (1 - .042 * (1 - t) ** 2 - (open ? .1 : .054) * t ** 5);
    const seam = t => (proto ? .445 : open ? .467 : turbo ? .572 : .62) * (1 - (angular ? .29 : .18) * t);
    function skin(x, t, lift = 0) {
      const v = Math.abs(x) / width(t);
      const arch = smooth(proto ? .47 : .5, proto ? .777 : .84, v);
      const flare = rise * arch * smooth(-.061, .206, t) * (1 - 2.6 * (t - (proto ? .47 : .55)) ** 2);
      const fold = Math.max(0, 1 - Math.abs(Math.abs(x) - seam(t) - .035) / (angular ? .072 : .125));
      const crown = open ? .03 * (1 - smooth(0, .38, v)) * Math.sin(Math.PI * t) : 0;
      const y = -.366 - drop * t * (.66 + .34 * t) - .013 * v ** 2 + flare + crown +
        fold * (angular ? .016 : .008) - (open ? .125 : .094) * smooth(.9, 1.04, v);
      return [x, y + lift, -mix(.86, nose, t) + cut * t ** 3 * v ** (angular ? 6 : 4)];
    }
    // A soft windshield shadow, sky glint on the creases and cooler outer
    // shoulders provide contrast even under a diffuse sky.
    function lacquer(hex) {
      const base = new T.Color(hex);
      return ([x, , z]) => {
        const t = (-z - .86) / (nose - .86), v = Math.abs(x) / width(t);
        const crease = Math.abs(x) - seam(t);
        const key = x < 0 ? 1 : .72;
        const horizon = smooth(.02, .68, t);
        const shade = .43 + .19 * horizon + .09 * smooth(.04, .25, t)
          - .17 * smooth(.84, .99, v) - .078 * smooth(.03, .15, crease);
        const glint = key * (.29 * Math.exp(-(((v - .846 + t * .065) / .064) ** 2))
          + .15 * Math.exp(-(((crease - .021) / .032) ** 2))
          + .046 * Math.exp(-(((v - .32 + .204 * t) / .124) ** 2)));
        return [base.r * shade + glint * .72, base.g * shade + glint * .88, base.b * shade + glint + .02];
      };
    }
    patch(88, 26, lacquer(paint), (u, t) => skin(width(t) * (2 * u - 1), t));
    // Extend the dark lip under the dashboard, even at wide aspect ratios.
    patch(88, 1, rubber, (u, t) => {
      const p = skin(width(0) * (2 * u - 1), 0);
      p[1] -= .132 * (1 - t);
      return p;
    });

    // Trim follows the same curved sheet, including the cutbacks at the nose.
    function insert(color, x, w, from, to, lift, depth = 1, across = 4) {
      patch(across, depth, color, (u, t) => {
        const a = mix(from, to, t);
        const mid = typeof x === 'function' ? x(a) : x;
        const span = typeof w === 'function' ? w(t) : w;
        return skin(mid + (u - .5) * span, a, typeof lift === 'function' ? lift(t) : lift);
      });
    }
    function stripe(x, w, hex) {
      insert(lacquer(hex), x, w, 0, .998, .0028, 26, 6);
    }
    function louvers(x, w, a, b, count) {
      const pitch = (b - a) / count;
      for (let i = 0; i < count; i++) {
        const t = a + pitch * i;
        insert(black, x, w, t, t + .877 * pitch, .0055, 2, 8);
        insert(iron, x, w - .009, t, t + .21 * pitch, k => .006 + k * .0035, 1, 8);
        insert(steel, x, w - .011, t + .16 * pitch, t + .27 * pitch, .01, 1, 8);
      }
    }

    // Tubular rails and recessed fasteners share the bonnet's material.
    function rail(color, a, b, radius, sides = 6) {
      const axis = new T.Vector3(...b).sub(new T.Vector3(...a)).normalize();
      const left = new T.Vector3(0, 1, 0).cross(axis).normalize();
      const up = axis.clone().cross(left);
      patch(sides, 1, color, (u, t) => {
        const angle = u * Math.PI * 2;
        return new T.Vector3(...(t ? b : a)).addScaledVector(left, radius * Math.cos(angle))
          .addScaledVector(up, radius * Math.sin(angle)).toArray();
      });
    }
    function disc(color, p, radius, lift = 0) {
      const first = positions.length / 3;
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8;
        vertex([p[0] + radius * Math.cos(a), p[1] + lift, p[2] - radius * Math.sin(a)], color);
        if (i > 1) indices.push(first, first + i - 1, first + i);
      }
    }
    function pin(x, t) {
      const p = skin(x, t, .015);
      disc(black, p, .036);
      disc(silver, p, .031, .002);
      disc(iron, p, .017, .004);
      disc(chrome, p, .009, .008);
      rail(steel, [x, p[1] + .008, p[2]], [x + .035, p[1] + .011, p[2] + .044], .004);
    }

    for (const s of [-1, 1]) {
      insert(iron, t => s * seam(t), .006, .06, .969, .0035, 28, 1);
      insert(lacquer(paint), t => s * (seam(t) + .008), .006, .067, .961, .004, 28, 1);
      if (model === 'apex') {
        // Closed pop-up lamp covers with a recessed surround.
        insert(black, .605 * s, .364, .636, .904, .007, 10, 12);
        insert(lacquer(paint), .605 * s, .345, .649, .891, .009, 10, 12);
      }
      if (model === 'sprint') stripe(.218 * s, .104, 0xc8ccd0);
      if (model === 'rally') {
        louvers(.347 * s, .152, .34, .646, 4);
        pin(.51 * s, .783);
      }
      if (muscle) stripe(.17 * s, .26, 0x171a20);
      if (open) {
        stripe(.195 * s, .018, 0xc8ccd0);
        // Domed chrome bezels over the two round lamp housings.
        patch(20, 10, ([x], t) => {
          const glare = .3 * smooth(.795, .945, t) + .108 * Math.sin(Math.abs(x - .566 * s) * 29);
          return [.425 + glare, .492 + glare, .559 + glare];
        }, (u, t) => {
          const r = Math.sin(t * Math.PI / 2), phi = u * Math.PI;
          return skin(s * .566 + .121 * r * Math.cos(phi), .706 + .168 * t, .067 * r * Math.sin(phi));
        });
      }
      if (turbo || proto) {
        const x = proto ? .794 : .648, count = proto ? 3 : 2;
        insert(black, s * x, .238, .73, .929, .007, 8, 10);
        for (let i = 0; i < count; i++) {
          const t = .756 + i * .15 / count;
          insert(chrome, s * x, .193, t, t + .024, .012, 2, 10);
        }
      }
      if (turbo) {
        // Tapered recessed NACA ducts on the wedge nose.
        const x = t => s * (.332 - .128 * t);
        insert(steel, x, t => .135 * (1 - t ** .62) + .012, .249, .605, .004, 14);
        insert(black, x, t => .126 * (1 - t ** .6), .25, .6, .007, 14);
        insert(iron, x, .108, .248, .29, t => .016 - .008 * t);
      }
      if (proto) {
        louvers(.828 * s, .176, .237, .568, 5);
        pin(.308 * s, .751);
      }
    }

    if (model === 'apex') {
      louvers(0, .627, .215, .411, 4);
      insert(black, 0, .088, .82, .939, .004, 3);
      insert(0xfaa51b, 0, t => .047 + .026 * t, .826, .931, .005, 3);
    }
    if (model === 'sprint') {
      for (const s of [-1, 1]) louvers(.376 * s, .191, .271, .396, 3);
    }
    if (model === 'rally') stripe(0, .351, 0x1556ca);
    if (proto) stripe(0, .321, 0xd51f32);
    if (muscle) {
      // Raised shaker scoop with a rounded lip and longitudinal ribs.
      patch(28, 16, rubber, (u, t) => {
        const x = .491 * (u - .5);
        const edge = (1 - smooth(.201, .2455, Math.abs(x))) * smooth(0, .138, t);
        return skin(x, .271 + .436 * t, .007 + edge * (.061 + .018 * t));
      });
      for (const s of [-1, 1]) {
        pin(.464 * s, .732);
        rail(steel, skin(.209 * s, .337, .068), skin(.209 * s, .699, .083), .0045);
      }
      for (let i = -3; i <= 3; i++) {
        const x = i * .052;
        rail(iron, skin(x, .347, .072), skin(x, .694, .085), .008);
        rail(steel, skin(x, .347, .079), skin(x, .694, .092), .0018);
      }
    }

    // Parked blades, spring links, pivots and rubber strips sit just above
    // the cowl. Single-arm systems leave the race cars' shoulders clear.
    function wiper(x, length) {
      const arm = open ? silver : iron;
      const blade = t => [x + length * t, -.344 - .036 * (t - .5) ** 2, -.887 - .051 * t];
      const hub = [x + length * .126, -.347, -.821];
      const joint = [x + length * .51, -.321, -.904];
      for (let i = 0; i < 4; i++) {
        const a = blade(i / 4), b = blade((i + 1) / 4);
        rail(black, a, b, .0058);
        rail(arm, [a[0], a[1] + .004, a[2]], [b[0], b[1] + .004, b[2]], .0025);
      }
      for (const t of [.237, .786]) {
        const top = blade(t);
        top[1] += .012;
        rail(rubber, joint, top, .0045);
        for (const dt of [-.143, .143]) rail(arm, top, blade(t + dt), .004);
      }
      rail(black, hub, joint, .009);
      rail(arm, [hub[0], hub[1] + .007, hub[2]], [joint[0], joint[1] + .01, joint[2]], .0035);
      disc(black, hub, .031, .005);
      disc(arm, hub, .024, .012);
      disc(steel, hub, .012, .015);
      disc(steel, joint, .012, .011);
      disc(black, joint, .006, .012);
    }
    if (proto || turbo) wiper(-.425, .892);
    else {
      wiper(open || model === 'rally' ? -.646 : -.673, .547);
      wiper(-.076, .551);
    }

    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = new T.MeshPhongMaterial({
      vertexColors: true, side: T.DoubleSide, shininess: 62, specular: 0x151515,
    });
    const body = new T.Mesh(geometry, material);
    body.name = 'Bonnet, wings and wipers';
    group.add(body);
    return group;
  };
})(window);
