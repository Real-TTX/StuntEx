'use strict';

// Each road car has its own moulding profile, controls and gauge layout.
// All measurements are in metres in the tilted dashboard's local frame.
(function (root) {
  const T = root.THREE;
  const black = 0x080c10, rubber = 0x171b20, graphite = 0x303743;
  const chrome = 0xdee2da, steel = 0x878f98, red = 0xcf2720;

  root.StuntExRoadDash = function ({ deck, fixed, panel, surface, cluster, pod, needles, casting, group }) {
    const { model, accent } = panel;
    deck.name = panel.name + ' fascia';
    cluster.name = panel.name + ' instruments';

    // Sweep the padded brow, its turned-under edge, and the piping along
    // the same contour. The upper surface runs back to the windshield.
    function cowl(profile, color, binding, thickness, steps = 80) {
      function strip(tint, a, b) {
        const xyz = [], indices = [];
        for (let i = 0; i <= steps; ++i) {
          const x = 2.2 * (i / steps - .5), y = profile(x);
          for (const [dy, z] of [a, b]) xyz.push(x, y + dy, z);
          const j = i * 2;
          if (i) indices.push(j - 2, j - 1, j, j, j - 1, j + 1);
        }
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        fixed.part(geo, tint, 0, 0, 0);
      }
      const rim = [[-.045, -.142], [-.004, -.028], [0, -.01], [0, .003],
        [-.004, .01], [-.01, .014], [-thickness, .014]];
      for (let i = 1; i < rim.length; i++) strip(color, rim[i - 1], rim[i]);
      strip(binding, rim.at(-1), [-thickness - .004, .014]);
      strip(black, [-thickness - .004, .014], [-thickness - .012, -.006]);
      strip(black, [-thickness - .012, -.006], [-.38, -.006]);
    }
    function dial(kind, x, y, radius, metal, hand, lip = .004) {
      // Recessed glass, a dark gasket and a rolled outer rim. The faces
      // and the jeweled centre pin remain stationary as the hand moves.
      pod.disc(black, x, y, .038, radius + 2.25 * lip, .084);
      pod.ring(graphite, x, y, .038, radius + lip * 1.8, lip * .56);
      pod.ring(metal, x, y, .041, radius + lip * 1.1, lip * .79);
      pod.ring(black, x, y, .041, radius + lip * .14, lip * .26);
      surface(cluster, kind, x, y, .04, 2 * radius, 2 * radius, 256, 256, false, true);
      const needle = group(cluster, x, y, .042);
      const pointer = casting(needle);
      const blade = new T.Shape();
      blade.moveTo(-.0021, -.21 * radius);
      blade.lineTo(-.0021, .14 * radius);
      blade.lineTo(-.0008, .91 * radius);
      blade.lineTo(.0008, .91 * radius);
      blade.lineTo(.0021, .14 * radius);
      blade.lineTo(.0021, -.21 * radius);
      blade.closePath();
      const geometry = new T.ExtrudeGeometry(blade, { depth: .001, bevelEnabled: false });
      pointer.part(geometry.clone(), 0x170e0e, .001, -.0012, -.0016);
      pointer.part(geometry, hand, 0, 0, 0);
      pointer.disc(graphite, 0, -.19 * radius, .0011, .0031, .0017);
      pointer.finish();
      pod.disc(black, x, y, .045, .0076, .005);
      pod.ring(metal, x, y, .045, .0057, .001);
      pod.disc(rubber, x, y, .046, .0047, .002);
      pod.disc(metal, x, y, .0465, .0021, .002);
      needles.push({ kind, needle });
    }
    function display(x, y, w, h, metal, chamfer = .006) {
      pod.slab(metal, x, y, .024, w + .014, h + .014, .048, chamfer);
      pod.slab(black, x, y, .028, w + .008, h + .008, .005, .004);
      surface(cluster, 'readout', x, y, .029, w, h, 320, 176, true);
    }
    // Recessed enamel model scripts with a pair of flanking metal ribs.
    // The paint is cached with the fixed dial faces.
    function emblem(x, y, w, ink, title, trim) {
      const half = w * .5;
      pod.slab(trim, x, y, .02, w + .004, .022, .006, .005);
      for (const sign of [-1, 1]) {
        pod.slab(trim, x + sign * (half + .014), y, .019, .025, .0035, .005);
        pod.slab(trim, x + sign * (half + .009), y - .006, .019, .014, .002, .005);
      }
      surface(cluster, 'emblem', x, y, .021, w, .019, 192, 48, false, false, c => {
        c.fillStyle = '#0b0e13';
        c.fillRect(0, 0, 192, 48);
        c.fillStyle = ink;
        c.font = 'italic 900 39px Arial, sans-serif';
        c.textBaseline = 'middle';
        c.textAlign = 'center';
        c.fillText(title, 96, 26, 179);
      });
    }
    function fascia(color, y = -.107, h = .3) {
      fixed.slab(color, 0, y, 0, 2.16, h, .09, .005);
    }
    function knob(x, y, r, metal = steel, color = rubber, z = .028) {
      fixed.disc(black, x, y, z - .008, r * 1.24, .035);
      fixed.ring(metal, x, y, z - .007, r * 1.07, .002);
      fixed.disc(color, x, y, z, r, .014);
      fixed.slab(chrome, x, y + .5 * r, z + .001, .0025, r * .68, .002);
    }
    function fastener(x, y, z) {
      fixed.disc(black, x, y, z, .006, .006);
      fixed.disc(steel, x, y, z + .001, .0045, .002);
      fixed.slab(rubber, x, y, z + .002, .007, .0015, .002);
    }
    function louvres(x, y, w, h, color, vertical = false, n = 6) {
      fixed.slab(color, x, y, .011, w + .009, h + .009, .027, .005);
      fixed.slab(black, x, y, .014, w, h, .006, .003);
      for (let i = 1; i <= n; ++i) {
        const t = i / (n + 1) - .5;
        fixed.slab(0x414951, x + (vertical ? w * t : 0), y + (vertical ? 0 : h * t),
          .019, vertical ? .003 : w - .006, vertical ? h - .006 : .003, .005);
      }
    }
    function plate(kind, x, y, w, h, px, py) {
      fixed.slab(black, x, y, .023, w + .012, h + .012, .04, .008);
      surface(deck, kind, x, y, .024, w, h, px, py, kind === 'trip');
    }
    function toggle(x, y, color, up) {
      fixed.disc(black, x, y, .019, .014, .02);
      fixed.ring(steel, x, y, .019, .011, .002);
      fixed.disc(graphite, x, y, .024, .008, .007);
      fixed.slab(chrome, x, y + up * .008, .035, .006, .018, .013);
      fixed.disc(color, x, y + up * .016, .038, .006, .008);
    }

    // Fluted rotary vents with a hollow hub and individually angled vanes.
    function turbine(x, y, r, trim) {
      fixed.disc(black, x, y, .021, r + .005, .048);
      fixed.ring(trim, x, y, .022, r, .004);
      fixed.ring(graphite, x, y, .022, r - .006, .003);
      for (let i = 0; i < 10; ++i) {
        const angle = i * Math.PI / 5;
        const vane = new T.BoxGeometry(.004, r * .72, .011);
        vane.rotateZ(-.32).translate(0, r * .51, 0).rotateZ(angle);
        fixed.part(vane, 0x59616a, x, y, .025);
      }
      fixed.disc(steel, x, y, .032, .012, .013);
      fixed.disc(black, x, y, .033, .009, .004);
    }

    function apex() {
      // Asymmetric driver's hood, red stitched bolster and a GT grab rail.
      const rise = x => Math.exp(-(((x + .092) / .254) ** 4));
      cowl(x => .058 + .048 * rise(x) + .008 * Math.cos(x * 13), 0x24262c, 0xe34335, .026);
      fascia(0x1d1b20);
      surface(deck, 'trim', 0, -.041, .002, 2.1, .154, 1024, 112);
      for (const s of [-1, 1]) {
        const x = s * .55;
        fixed.slab(0x7e1418, x, -.07, .007, .47, .079, .02, .024);
        fixed.slab(0xe44732, x, -.037, .008, .425, .003, .005);
      }
      turbine(-.402, -.022, .059, 0xa2a39f);
      turbine(.621, -.023, .06, 0xa2a39f);
      plate('badge', .448, -.007, .144, .033, 300, 58);
      fixed.slab(black, .451, -.074, .031, .185, .031, .039, .01);
      fixed.slab(steel, .451, -.063, .033, .155, .004, .009);
      louvres(-.604, -.004, .174, .058, rubber);
      plate('buttons', .238, .044, .154, .057, 188, 76);
      pod.slab(black, 0, .002, .012, .406, .181, .088, .067);
      pod.slab(0x292b33, 0, .002, .016, .387, .159, .026, .054);
      pod.slab(0xb72d20, 0, .07, .018, .211, .004, .006);
      for (const sign of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          pod.part(new T.BoxGeometry(.007, .012, .004).rotateZ(-.45),
            [0xffce73, 0xf97629, 0xec3e32][i], sign * (.084 + i * .013), .055, .018);
        }
      }
      emblem(0, -.05, .051, '#ffe2bd', 'GT', 0x934325);
      dial('speed', -.119, -.009, .05, steel, 0xff4930);
      dial('rpm', .119, -.009, .05, steel, 0xff4930);
      display(0, .012, .109, .063, 0x9b4724);
    }

    function roadster() {
      // Twin humps flow into the passenger side. The two ivory instruments
      // sit in separate deep chrome cups, without a common instrument hood.
      const hump = (x, center, span) => Math.exp(-(((x - center) / span) ** 2));
      cowl(x => .046 + .063 * hump(x, -.1, .231) + .039 * hump(x, .456, .168),
        0x2e5245, 0xead8b5, .024);
      fascia(0x9f542d, -.123);
      surface(deck, 'trim', 0, -.064, .002, 1.99, .166, 1024, 112);
      fixed.slab(chrome, 0, -.112, .005, 2, .006, .009);
      fixed.slab(0x72442c, .526, -.036, .01, .342, .128, .02, .038);
      fixed.slab(0xe1bb85, .526, -.036, .014, .334, .12, .012, .035);
      fixed.slab(0x27463b, .526, -.036, .018, .324, .11, .012, .031);
      fixed.disc(chrome, .525, -.011, .022, .014, .008);
      fixed.slab(black, .525, -.011, .025, .013, .003, .004);
      // A brass model script sits on the passenger glovebox.
      surface(deck, 'script', .527, -.06, .019, .145, .043, 256, 72, false, false, c => {
        c.fillStyle = '#1e362f'; c.fillRect(0, 0, 256, 72);
        c.font = 'italic bold 52px Georgia, serif';
        c.textBaseline = 'middle'; c.textAlign = 'center';
        c.fillStyle = '#080f10'; c.fillText('Lido S', 129, 40);
        c.fillStyle = '#ffdb99'; c.fillText('Lido S', 128, 37);
        c.fillRect(9, 35, 29, 3); c.fillRect(218, 35, 29, 3);
      });
      fixed.slab(chrome, .239, .034, .01, .17, .058, .026, .024);
      fixed.slab(0x244237, .239, .034, .014, .159, .05, .009, .021);
      for (let i = 0; i < 4; ++i) toggle(.18 + i * .039, .034, i === 3 ? 0xa0221b : chrome, i % 2 ? 1 : -1);
      fixed.slab(0x613720, -.525, -.03, .01, .305, .101, .025, .04);
      for (let i = 0; i < 3; i++) {
        const x = -.445 - i * .078;
        knob(x, -.03, .024, chrome, 0x233d34);
        fixed.ring(chrome, x, -.03, .023, .033, .002);
      }
      // A brass-edged bridge joins the two deep cups. Give the ivory
      // counter the full height between the top and bottom rails.
      pod.slab(0x302318, 0, -.002, .01, .244, .111, .049, .019);
      pod.slab(0xd3a972, 0, -.002, .013, .244, .105, .008, .016);
      pod.slab(0x163b2f, 0, -.002, .016, .244, .098, .007, .014);
      for (const sign of [-1, 1]) pod.disc(0x133227, sign * .126, -.003, .032, .07, .065);
      dial('speed', -.126, -.003, .054, chrome, 0x963321, .005);
      dial('rpm', .126, -.003, .054, chrome, 0x963321, .005);
      display(0, -.002, .104, .072, chrome, .014);
    }

    function muscle() {
      // Long timber radio console, polished horizontal rails, a ribbon
      // speedometer and an off-axis tach in a separate metal housing.
      cowl(() => .078, 0x362a27, chrome, .027, 2);
      fascia(0x3e2017, -.114);
      surface(deck, 'wood', 0, -.034, .003, 2.05, .16, 1024, 112);
      for (const y of [.04, -.096, -.106]) fixed.slab(chrome, 0, y, .009, 2.04, .004, .011);
      louvres(-.545, -.019, .365, .069, chrome, true, 28);
      fixed.slab(chrome, -.543, -.02, .021, .347, .006, .012);
      plate('radio', .468, -.018, .211, .084, 227, 88);
      fixed.slab(0x221814, .24, .034, .007, .163, .067, .015, .009);
      for (const x of [.198, .281]) knob(x, .034, .018, chrome);
      for (const y of [-.006, -.023, -.04, -.057]) fixed.slab(chrome, .669, y, .015, .104, .006, .025);
      pod.slab(0x29201e, .002, 0, .01, .399, .144, .081, .012);
      pod.slab(chrome, .002, 0, .013, .389, .128, .032, .01);
      pod.slab(0x18161a, .002, 0, .017, .38, .12, .01, .006);
      emblem(.045, -.039, .074, '#ffcd87', 'V8', 0xbd905b);
      for (const sign of [-1, 1]) pod.slab(steel, .045 + sign * .095, -.039, .019, .052, .003, .006);
      dial('rpm', -.129, -.007, .046, chrome, 0xff653b);
      display(.042, .018, .215, .069, 0x9e886e, .002);
    }

    function sprint() {
      // A stepped injection-moulded dash with cassette deck, box vents,
      // two mechanical sliders and an offset, high-mounted green LCD.
      cowl(x => .06 + .036 * Math.max(0, Math.min(1, (.342 - Math.abs(x + .1)) * 14)),
        0x223135, 0x101619, .024);
      fascia(0x324d50);
      fixed.slab(0x13292e, 0, -.048, .004, 2.12, .095, .014);
      for (let i = 0; i < 4; ++i) {
        fixed.slab([0x38af99, 0x79d4bb, 0xe9e9cf, 0xe95631][i],
          0, -.092 - i * .006, .007, 2.11, .004, .008);
      }
      louvres(-.581, -.015, .204, .087, rubber);
      louvres(.648, -.018, .112, .091, rubber);
      fixed.slab(steel, -.582, -.016, .023, .017, .015, .009);
      fixed.slab(0x151d23, -.391, -.022, .012, .112, .101, .02, .009);
      for (const x of [-.416, -.367]) {
        fixed.slab(graphite, x, -.02, .026, .039, .077, .021, .004);
        fixed.slab(x < -.4 ? 0xf75337 : accent, x, -.002, .028, .02, .006, .008);
        for (let i = 0; i < 3; ++i) fixed.slab(black, x, -.034 - .006 * i, .029, .028, .0025, .003);
      }
      fixed.slab(rubber, .237, .04, .016, .17, .064, .038, .006);
      for (let i = 0; i < 2; i++) {
        const y = .052 - .026 * i;
        fixed.slab(black, .237, y, .019, .147, .012, .008);
        fixed.slab(i ? chrome : 0x2d99ca, .201, y, .02, .071, .003, .005);
        fixed.slab(i ? steel : red, .273, y, .02, .07, .003, .005);
        fixed.slab(chrome, i ? .271 : .212, y, .033, .018, .014, .014);
      }
      plate('radio', .448, -.022, .215, .077, 227, 88);
      pod.slab(rubber, .02, .011, .009, .335, .132, .083, .013);
      pod.slab(0x202c2f, .059, .019, .016, .229, .118, .018, .008);
      dial('rpm', -.099, .002, .06, 0x76cebe, 0xff6a33);
      display(.064, .018, .16, .075, graphite);
      for (let i = 0; i < 7; ++i) pod.slab(i === 3 ? 0xe75527 : steel, .01 + i * .017, -.034, .021, .013, .004, .008);
    }

    function rally() {
      // The co-driver gets a trip unit, a bolted blue grab bar and a separate
      // fuse strip. The driver has a white high-contrast competition tach.
      cowl(x => .055 + .007 * Math.cos(x * 9), 0x1d232a, 0x424c59, .018);
      fascia(0x475568);
      fixed.slab(0x9ca5a7, .093, -.034, .005, 1.65, .159, .011, .01);
      for (let i = -5; i <= 5; i++) for (const y of [.028, -.1]) fastener(i * .136, y, .01);
      fixed.slab(0x153a78, -.544, -.033, .016, .35, .12, .034, .011);
      fixed.slab(black, -.544, -.033, .019, .336, .104, .008, .008);
      for (let i = 0; i < 5; ++i) {
        const x = -.669 + i * .042;
        toggle(x, -.035, i ? chrome : red, i % 2 ? -1 : 1);
        fixed.slab(i % 2 ? 0xa62227 : 0x47d893, x, .002, .024, .023, .007, .01);
      }
      fixed.ring(red, -.43, -.03, .028, .034, .005);
      fixed.disc(red, -.43, -.03, .031, .017, .019);
      fixed.slab(0xda2128, -.43, -.03, .04, .058, .012, .01, .005);
      plate('trip', .462, .005, .205, .098, 228, 110);
      fixed.slab(0x17222d, .645, -.016, .016, .121, .116, .027, .006);
      for (let i = 0; i < 4; ++i) for (let j = 0; j < 3; ++j) {
        const x = .607 + i * .025, y = -.048 + j * .031;
        fixed.slab([0xd62d2d, 0xffae2b, 0x2165b9][(i + j) % 3], x, y, .024, .018, .023, .009);
        fixed.slab(chrome, x, y + .003, .025, .009, .004, .003);
      }
      for (const x of [.372, .678]) {
        fixed.slab(graphite, x, -.085, .047, .035, .037, .059, .006);
        fastener(x, -.084, .048);
      }
      fixed.part(new T.CylinderGeometry(.013, .013, .288, 16).rotateZ(Math.PI / 2), 0x1858b3, .525, -.087, .035);
      fixed.part(new T.CylinderGeometry(.016, .016, .177, 16).rotateZ(Math.PI / 2), rubber, .525, -.087, .035);
      fixed.slab(graphite, .241, .038, .019, .178, .072, .041, .011);
      for (let i = 0; i < 3; ++i) {
        const x = .187 + i * .053;
        fixed.disc(black, x, .038, .022, .024, .012);
        fixed.ring(steel, x, .038, .025, .02, .0025);
        fixed.disc([red, 0xdec536, accent][i], x, .038, .03, .015, .012);
      }
      pod.slab(0x12161a, -.054, .009, .011, .254, .119, .062, .007);
      pod.slab(0x214da5, -.087, .008, .015, .18, .105, .011, .006);
      for (const y of [-.031, .047]) {
        pod.disc(steel, -.161, y, .019, .007, .006);
        pod.disc(black, -.161, y, .02, .0034, .002);
      }
      pod.slab(0xffcb16, -.161, .008, .018, .006, .043, .005);
      display(-.064, .009, .143, .075, steel);
      dial('rpm', .093, .003, .068, 0x1c2834, 0xf52c1a, .006);
      for (const y of [-.029, .044]) fastener(.149, y, .011);
    }

    function turbo() {
      // A low faceted wedge and an uninterrupted, louvred glass band.
      const wedge = x => Math.max(0, Math.min(.04, (.33 - Math.abs(x + .082)) * .37));
      cowl(x => .062 + wedge(x), 0x211e31, 0xbd83fc, .021, 44);
      fascia(0x121321);
      fixed.slab(0x221b36, 0, -.037, .006, 2.03, .142, .018);
      for (let i = 0; i < 9; ++i) {
        fixed.slab(i === 8 ? accent : 0x514761, 0, .028 - .015 * i, .01, 2.08, .004, .008);
      }
      fixed.slab(black, -.498, -.028, .018, .355, .104, .032, .027);
      fixed.slab(0x33244b, -.498, -.028, .021, .335, .091, .009, .021);
      for (let i = 0; i < 10; ++i) {
        const fin = new T.BoxGeometry(.012, .052, .017).rotateZ(-.46);
        fixed.part(fin, i < 3 ? 0xbb83ed : graphite, -.616 + i * .026, -.026, .024);
      }
      plate('trip', .463, -.022, .204, .101, 228, 110);
      for (let i = 0; i < 3; i++) {
        fixed.slab(black, .647, .012 - i * .037, .018, .093, .032, .021, .006);
        fixed.slab(i === 1 ? 0x71e3de : accent, .645, .014 - i * .037, .02, .066, .006, .005);
      }
      fixed.slab(black, .242, .031, .016, .165, .07, .04, .014);
      for (let i = 0; i < 5; ++i) {
        fixed.slab(0x4c4460, .185 + i * .028, .031, .022, .023, .042, .011, .004);
        fixed.slab(i === 4 ? red : 0x79e8eb, .185 + i * .028, .039, .024, .014, .004, .004);
      }
      pod.slab(0x483864, 0, .009, .012, .399, .153, .069, .049);
      pod.slab(0x10101b, 0, .009, .016, .383, .138, .017, .043);
      emblem(0, -.043, .098, '#dab9ff', 'TURBO', 0x694d98);
      for (const s of [-1, 1]) for (let i = 0; i < 6; ++i) {
        pod.slab(i === 0 || i === 5 ? accent : 0x63567d, .149 * s, .05 - i * .016, .019, .026, .006, .009);
      }
      display(0, .023, .224, .088, 0x38334c);
    }

    ({ apex, sprint, roadster, muscle, rally, turbo })[model]();
  };
})(window);
