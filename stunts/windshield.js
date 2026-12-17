'use strict';

(function (root) {
  const rubber = 0x080c10, shadow = 0x030507, graphite = 0x1b2128;
  const nickel = 0x69747e, chrome = 0xc3cbd1, light = 0xf2f5ef;
  // Widths are half widths at one metre. Rake controls the curve from
  // the roof rail down to the quarter light. A low exponent squares the lens.
  const designs = {
    apex:      { body: 0xdd2114, trim: 0x333139, edge: 0xcf884f, foot: .654, post: .036, rake: 2.45,
      lens: [.109, .057, .52, .12, .09] },
    sprint:    { body: 0x00988f, trim: 0x54615f, edge: 0x60b5a5, foot: .681, post: .030, rake: 3.2,
      lens: [.103, .063, .38, .04, .02] },
    rally:     { body: 0x1758c5, trim: 0x242936, edge: 0xe7edf3, foot: .662, post: .032, rake: 2.75,
      lens: [.105, .062, .42, .02, -.04] },
    muscle:    { body: 0xe56819, trim: 0x43332a, edge: 0xb9afa1, foot: .678, post: .031,
      lens: [.101, .057, .26, .03, -.03] },
    turbo:     { body: 0x7233c2, trim: 0x252535, edge: 0x985add, foot: .638, post: .042,
      lens: [.110, .054, .56, .26, .16] },
    roadster:  { body: 0x0b9760, trim: 0x96532f, edge: 0xcd9567, foot: .670, post: .023, rake: 2.3,
      lens: [.091, .065, 1, .02, .02] },
    prototype: { body: 0xcb1b2a, trim: 0x202129, edge: 0xdc2a25, foot: .646, post: .043, rake: 2.3,
      lens: [.109, .053, .55, .07, .13] },
    formula:   { body: 0x1746c4, edge: 0xffc81c, lens: [.109, .051, .40, .07, -.02] },
  };

  // Perspective construction lines, with the optical axis 34% down the screen.
  // The actual mesh vertices are in metres in the driver's coordinate system.
  const point = (x, y, depth) => [x * depth, (.34 - y) * 1.12 * depth, -depth];
  const tau = 2 * Math.PI;

  // A single indexed mesh per finish keeps trim, fasteners and both mirror
  // shells cheap to draw. The two live images have their own UVs and material.
  class Surface {
    constructor(glass = false) {
      this.glass = glass;
      this.positions = [];
      this.colors = [];
      this.indices = [];
    }

    vertex(p, color) {
      this.positions.push(...p);
      const rgb = this.glass ? color[0] : color;
      this.colors.push((rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255);
      if (this.glass) this.colors.push(color[1]);
    }

    band(steps, a, b, first, last = first) {
      let n = this.positions.length / 3;
      for (let i = 0; i <= steps; i++, n += 2) {
        this.vertex(a(i / steps), first);
        this.vertex(b(i / steps), last);
        if (i) this.indices.push(n - 2, n - 1, n, n, n - 1, n + 1);
      }
    }

    disc(x, y, depth, r, color, sides = 10) {
      const n = this.positions.length / 3;
      this.vertex(point(x, y, depth), color);
      for (let i = 0; i < sides; i++) {
        const a = i / sides * tau;
        this.vertex(point(x + r * Math.cos(a), y - r * Math.sin(a) / 1.12, depth), color);
        this.indices.push(n, n + 1 + i, n + 1 + (i + 1) % sides);
      }
    }

    bolt(x, y, depth, r) {
      this.disc(x, y, depth, r, shadow);
      this.disc(x, y - .12 * r, depth - .001, r * .79, chrome);
      this.disc(x, y, depth - .002, r * .42, graphite, 6);
    }

    mount(group, name, shine = 0x090909) {
      if (!this.indices.length) return;
      const T = root.THREE;
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
      geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, this.glass ? 4 : 3));
      geometry.setIndex(this.indices);
      const shared = { side: T.DoubleSide, vertexColors: true };
      if (!this.glass) geometry.computeVertexNormals();
      const material = this.glass
        ? new T.MeshBasicMaterial({ ...shared, transparent: true, depthWrite: false, toneMapped: false })
        : new T.MeshPhongMaterial({ ...shared, specular: shine, shininess: 42 });
      const mesh = new T.Mesh(geometry, material);
      mesh.name = name;
      group.add(mesh);
    }
  }

  function header(model, style, shell, glass) {
    const open = model === 'roadster', competition = model === 'prototype' || model === 'rally';
    const arch = x => open ? .077 + .056 * x ** 2 : .012 + (competition ? .078 : .055) * x ** 4;
    const edge = (dy, depth) => t => {
      const x = t * 2.1 - 1.05;
      return point(x, arch(x) + dy, depth + .045 * (1 - x * x));
    };
    if (open) {
      // The roadster has a polished standalone frame with sky above it.
      shell.band(36, edge(-.029, .747), edge(-.022, .732), graphite, chrome);
      shell.band(36, edge(-.022, .732), edge(-.007, .73), light, nickel);
      shell.band(36, edge(-.007, .73), edge(0, .74), graphite, chrome);
    } else {
      shell.band(36, edge(-.18, .705), edge(0, .735), shadow, style.trim);
      shell.band(36, edge(-.005, .727), edge(0, .734), graphite, shadow);
    }
    shell.band(36, edge(0, .737), edge(.01, .751), rubber, graphite);
    const tint = competition ? 0x11233d : 0x13505f;
    glass.band(36, edge(.01, .80), edge(open ? .067 : .14, .84), [tint, open ? .13 : .34], [tint, 0]);
    if (competition) {
      shell.band(36, edge(.01, .752), edge(.024, .758), style.body);
      shell.band(36, edge(.024, .758), edge(.027, .762), style.edge);
    }
  }

  function sideFrame(model, style, side, shell, glass) {
    const open = model === 'roadster', rally = model === 'rally', race = model === 'prototype';
    const classic = open || model === 'muscle';
    const xAt = y => {
      // The V8 has straight window posts. The Turbo's much lower roof meets a
      // short, faceted lower rail right at the front of the mirror mounting.
      if (model === 'muscle') return Math.max(.995 - .66 * y, style.foot + .108 * (.68 - y));
      if (model === 'turbo') return Math.max(.987 - .71 * y, style.foot + .31 * (.62 - y), style.foot);
      return style.foot + (.99 - style.foot) * Math.max(0, 1 - y / .74) ** style.rake;
    };
    const width = y => style.post * (1 + 1.9 * Math.max(0, y - .46));
    // Locations across the rounded pillar, from the windshield seal to the
    // outboard weatherstrip. Keep the lower mounting shoe below mirror level.
    const post = (u, y, offset) => point(side * (xAt(y) + u * width(y)), y, .76 + .14 * y + offset);
    const start = open ? .107 : -.01;
    const rail = (u, d, from = start, to = 1.07) => t => post(u, from + t * (to - from), d);
    shell.band(32, rail(-1.07, .018), rail(-.81, .009), shadow, rubber);
    shell.band(32, rail(-.81, .009), rail(-.62, -.003), classic ? light : nickel, graphite);
    shell.band(32, rail(-.62, -.003), rail(.29, -.018), open ? chrome : style.trim, open ? nickel : graphite);
    shell.band(32, rail(.29, -.018), rail(.63, -.015), classic ? graphite : style.trim, classic ? light : nickel);
    shell.band(32, rail(.63, -.015), rail(.91, .004), rubber, shadow);
    shell.band(32, rail(.91, .004), rail(1.05, .016), open ? chrome : style.body, graphite);
    if (race || open) {
      for (const y of [.145, .283, .409, .56]) shell.bolt(side * xAt(y), y, .735 + .14 * y, .009);
    } else if (model === 'sprint') {
      for (let i = 0; i < 6; i++) {
        const y = .477 + i * .013;
        shell.band(1, rail(-.45, -.024, y, y + .008), rail(.3, -.024, y, y + .008), graphite, rubber);
      }
    } else if (model === 'apex' || model === 'muscle') {
      for (let i = 0; i < 38; i++) {
        const y = .043 + .017 * i;
        shell.band(1, rail(-.37, -.019, y, y + .009), rail(-.27, -.019, y, y + .009), style.edge);
      }
    } else if (model === 'turbo') {
      shell.band(32, rail(-.32, -.018), rail(-.12, -.018), style.edge, style.body);
    }

    if (rally) {
      // Blue powder-coated cage with silver collars and a wrapped upper pad.
      const tube = (angle, from, to, radius) => t => {
        const y = from + (to - from) * t;
        const x = xAt(y) - .056 + radius * Math.sin(angle);
        return point(side * x, y, .732 + .115 * y - radius * Math.cos(angle));
      };
      const wrap = (from, to, radius, tint) => {
        const segments = Math.ceil(32 * (to - from));
        for (let k = -4; k < 4; k++) {
          shell.band(segments, tube(k * .4, from, to, radius), tube((k + 1) * .4, from, to, radius), tint);
        }
      };
      wrap(0, 1.07, .024, style.body);
      wrap(.03, .27, .029, graphite);
      for (const y of [.069, .25, .48, .50, .672]) wrap(y, y + .013, .031, nickel);
    }

    // Very faint reflections along the glass only, leaving the central road
    // completely clear. A narrow black border fades toward the centre.
    glass.band(32, rail(-1.07, .02), rail(-1.52, .036), [rubber, .56], [rubber, 0]);
    if (!open) {
      const rim = rail(1.05, .045, .078, .75);
      const window = t => point(side * 1.04, .078 + .672 * t, .85);
      glass.band(24, rim, window, [0x193043, .055], [0x142738, .16]);
      glass.band(1, t => point(side * (.866 + .18 * t), .31 - .179 * t, .86),
        t => point(side * (.866 + .18 * t), .31 - .085 * t, .86), [0xd3edff, .07], [0xd3edff, 0]);
    }
    const sill = (drop, depth) => t => point(side * (style.foot - .015 + .46 * t),
      .703 - .11 * t + drop, depth - .09 * t);
    shell.band(5, sill(0, .837), sill(.012, .818), classic ? chrome : nickel, rubber);
    shell.band(5, sill(.012, .818), sill(.032, .804), open ? style.body : rubber, graphite);
    shell.band(5, sill(.032, .804), sill(.052, .797), style.trim, rubber);
    shell.band(5, sill(.052, .797), sill(.51, 1.27), graphite, shadow);
    shell.band(5, sill(.061, .784), sill(.066, .782), style.edge);

    if (!open) {
      // Quarter-light trim and the small triangular mounting plate.
      const foot = (x, y) => point(side * x, y, .83);
      const at = (u, y) => t => foot(style.foot + u + .07 * t, y + .156 * t);
      shell.band(1, at(-.012, .557), at(.019, .557), graphite, rubber);
      shell.band(1, t => foot(style.foot + .009, .557 + .155 * t), at(.019, .557), graphite, style.trim);
      if (race || rally) {
        shell.bolt(side * (style.foot + .043), .672, .806, .011);
      } else {
        // Perforated tweeter grille, with a bright machined bezel.
        const x = side * (style.foot + .045), y = .681;
        shell.disc(x, y, .804, .035, shadow, 24);
        shell.disc(x, y, .803, .032, classic ? chrome : nickel, 24);
        shell.disc(x, y, .802, .029, graphite, 24);
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
          if (i * i + j * j <= 6) shell.disc(x + i * .0095, y + j * .0085, .8, .0037, shadow, 6);
        }
      }
    }
  }

  function sideMirror(model, style, side, texture, shell, mirrors) {
    const T = root.THREE;
    const open = model === 'roadster', retro = open || model === 'muscle';
    const race = model === 'formula' || model === 'prototype';
    const [w, h, power, taper, tilt] = style.lens;
    const cx = open ? .862 : .854, cy = race ? .468 : .482;
    const strut = (x, y, end, width, finish) => {
      const post = angle => t => point(side * (x + (end - x) * t + width * Math.sin(angle) * (1 - .34 * t)),
        y + (cy + .037 - y) * t, .902 + t * .25 - width * Math.cos(angle));
      for (let i = -3; i < 3; i++) {
        const tint = retro && i === -2 ? light : i === 2 ? graphite : finish;
        shell.band(1, post(i * .49), post((i + 1) * .49), tint);
      }
    };
    if (model === 'formula') {
      strut(.33, 1.07, .835, .023, graphite);
      strut(.41, 1.07, .874, .012, style.body);
    } else if (model === 'prototype') {
      strut(.671, .69, .823, .021, graphite);
      strut(.725, .703, .874, .012, style.body);
    } else if (open) {
      strut(.759, .69, .842, .015, chrome);
    } else {
      strut(style.foot + .026, .672, .798, retro ? .029 : .043, retro ? nickel : graphite);
    }

    // Shape the pod around the same rounded, tapered outline as its lens.
    // The recess and chamfer sit at different depths from the painted shell.
    const steps = 48;
    const curve = t => Math.abs(t) < 1e-10 ? 0 : Math.sign(t) * Math.abs(t) ** power;
    const ring = (margin, depth) => t => {
      const a = t * tau, u = curve(Math.cos(a)), v = curve(Math.sin(a));
      const x = cx + (w + margin) * u;
      const y = cy - (h + margin) / 1.12 * (v * (1 - taper * u) + tilt * u);
      return point(side * x, y, depth - .012 * u);
    };
    const paint = retro ? chrome : style.body;
    shell.band(steps, ring(.026, 1.042), ring(.023, 1.012), rubber, paint);
    shell.band(steps, ring(.023, 1.012), ring(.016, .993), paint, retro ? light : style.edge);
    shell.band(steps, ring(.016, .993), ring(.011, .991), retro ? nickel : graphite, shadow);
    shell.band(steps, ring(.011, .991), ring(.003, .993), rubber, graphite);
    shell.band(steps, ring(.003, .993), ring(0, 1), nickel, rubber);

    const vertices = point(side * cx, cy, 1), uv = [.5, .5], indices = [];
    const lens = ring(0, 1);
    for (let i = 0; i < steps; i++) {
      const p = lens(i / steps);
      vertices.push(...p);
      // Both render targets arrive horizontally flipped. Preserve the same
      // left-to-right UV direction on the two mirrored bezels.
      uv.push(.5 + (p[0] / -p[2] - side * cx) / (2 * w),
        .5 + (p[1] / -p[2] - (.34 - cy) * 1.12) / (2 * h * (1 + taper + Math.abs(tilt))));
      const b = i + 1, c = (i + 1) % steps + 1;
      if (side > 0) indices.push(0, b, c);
      else indices.push(0, c, b);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const lensMesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ map: texture, toneMapped: false }));
    lensMesh.name = side < 0 ? 'Left mirror glass' : 'Right mirror glass';
    mirrors.add(lensMesh);
  }

  root.StuntExWindshield = function (model, leftTexture, rightTexture) {
    const T = root.THREE, frame = new T.Group(), mirrors = new T.Group();
    const style = designs[model] || designs.apex;
    const shell = new Surface(), glass = new Surface(true), pods = new Surface();
    if (model !== 'formula') {
      header(model, style, shell, glass);
      for (const side of [-1, 1]) sideFrame(model, style, side, shell, glass);
      shell.mount(frame, 'Windshield frame and door tops');
      glass.mount(frame, 'Tint and side glazing');
    }
    sideMirror(model, style, -1, leftTexture, pods, mirrors);
    sideMirror(model, style, 1, rightTexture, pods, mirrors);
    pods.mount(mirrors, 'Side mirror housings', 0x242424);
    return { frame, mirrors };
  };
})(globalThis);
