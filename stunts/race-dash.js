'use strict';

(function (root) {
  const T = root.THREE;
  const black = 0x080a0f, charcoal = 0x192028, darkMetal = 0x424e5b;
  const nickel = 0x909ba3, silver = 0xe7e6d9, blue = 0x1237ab;
  const yellow = 0xffc72b, red = 0xce1926;
  const tau = 2 * Math.PI;

  function lettering(c, text, x, y, size, color = '#eff2ee') {
    c.fillStyle = color;
    c.font = 'bold ' + size + 'px Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, x, y);
  }

  function carbon(c, w, h) {
    c.fillStyle = '#10141a';
    c.fillRect(0, 0, w, h);
    c.save();
    c.transform(1, 0, -.52, 1, 0, 0);
    for (let y = 0; y < h; y += 6) {
      for (let x = (y % 12); x < w + h; x += 12) {
        c.fillStyle = '#232933';
        c.fillRect(x, y, 10, 4);
        c.fillStyle = '#353c44';
        c.fillRect(x, y, 9, 1);
      }
    }
    c.restore();
  }

  root.StuntExRaceDash = function ({ deck, fixed, panel, surface }) {
    const { disc, ring, slab, part } = fixed;
    function shell(outline, face, depth, color) {
      const path = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
      const shape = new T.ExtrudeGeometry(path, {
        depth, bevelThickness: .002, bevelSize: .002, bevelSegments: 2
      });
      part(shape, color, 0, 0, face - depth - .002);
    }
    function rod(x, y1, z1, y2, z2, radius, color) {
      const length = Math.hypot(y2 - y1, z2 - z1);
      const tube = new T.CylinderGeometry(radius, radius, length, 10);
      tube.rotateX(Math.atan2(z2 - z1, y2 - y1));
      part(tube, color, x, (y1 + y2) / 2, (z1 + z2) / 2);
    }
    function fastener(x, y, z) {
      disc(nickel, x, y, z, .005, .005);
      slab(black, x, y, z + .0008, .006, .0017, .001);
    }

    // The F6 surrounds the driver with two low, scalloped monocoque rims.
    // Keep the entire front suspension and the striped nose in the opening.
    if (panel.model === 'formula') {
      for (const s of [-1, 1]) {
        const rim = (rise, z, color) => shell([
          [.24, -.22], [.24, -.147], [.49, -.115], [.531, -.064],
          [.553, -.014], [.593, .005], [.73, .005], [.84, .061], [1, .061], [1, -.22]
        ].map(([x, y]) => [s * x, y + rise]), z, .025, color);
        rim(.009, -.034, blue);
        rim(.002, -.023, yellow);
        rim(-.003, -.011, black);
        rim(-.012, 0, charcoal);
        const x = .626 * s;
        slab(black, x, -.07, .006, .153, .115, .013, .018);
        surface(deck, 'tub', x, -.069, .007, .141, .096, 282, 192, false, false, c => {
          carbon(c, 282, 192);
          if (s < 0) {
            lettering(c, 'PULL', 141, 27, 38, '#ffefaf');
            c.fillStyle = '#ffd345';
            c.beginPath(); c.moveTo(115, 52); c.lineTo(167, 52);
            c.lineTo(141, 78); c.fill();
          } else {
            lettering(c, 'BIAS', 141, 27, 36);
            for (let i = -5; i <= 5; i++) {
              c.save(); c.translate(141, 128); c.rotate(i * .39);
              c.fillStyle = i === 0 ? '#ffc623' : '#e5ebf5';
              c.fillRect(-3, -75, 6, i % 2 ? 10 : 18);
              c.restore();
            }
            lettering(c, '−', 40, 122, 42);
            lettering(c, '+', 246, 122, 42);
          }
        });
        for (const offset of [-.055, .055]) fastener(x + offset, -.032, .01);
        const y = -.082;
        if (s < 0) {
          disc(nickel, x, y, .018, .027, .011);
          disc(black, x, y, .021, .02, .006);
          disc(silver, x, y, .041, .007, .022);
          slab(red, x, y, .052, .083, .026, .016, .006);
          slab(0xff5953, x, y + .009, .053, .068, .003, .003);
        } else {
          disc(black, x, y, .015, .03, .009);
          disc(darkMetal, x, y, .026, .025, .011);
          disc(yellow, x, y, .030, .021, .005);
          const knob = new T.BoxGeometry(.008, .034, .005).rotateZ(.39);
          part(knob, black, x, y, .032);
        }
      }
      return;
    }

    // Orion P1. A padded brow runs into raised outboard air ducts. The
    // central recess is reserved for the instruments on the racing wheel.
    const contour = [
      [0, .032], [.209, .032], [.268, .052], [.456, .052],
      [.525, .025], [.622, .025], [.723, -.013], [1.01, -.013]
    ];
    const brow = (drop, z, depth, color) => {
      const top = [...contour.slice(1).reverse().map(([x, y]) => [-x, y]), ...contour];
      shell([...top.map(([x, y]) => [x, y - drop]), [1.01, -.36], [-1.01, -.36]], z, depth, color);
    };
    brow(0, -.033, .097, black);
    brow(.003, -.012, .036, charcoal);
    brow(.012, -.006, .013, red);
    brow(.017, 0, .008, black);
    surface(deck, 'trim', 0, -.098, .001, 1.86, .136, 2048, 150, false, false, c => carbon(c, 2048, 150));
    for (const s of [-1, 1]) {
      // Recessed circular air outlet with a conical array of radial blades.
      const x = s * .569, y = -.045;
      disc(black, x, y, .014, .065, .021);
      ring(darkMetal, x, y, .015, .059, .005);
      ring(nickel, x, y, .017, .054, .002);
      for (let j = 0; j < 11; j++) {
        const a = j * tau / 11;
        const fin = new T.BoxGeometry(.005, .037, .012)
          .rotateY(.6).rotateZ(.35).translate(0, .032, 0).rotateZ(a);
        part(fin, darkMetal, x, y, .022);
      }
      disc(nickel, x, y, .029, .017, .012);
      disc(black, x, y, .032, .014, .007);
      slab(red, x, y, .036, .02, .005, .005);
      for (let j = 0; j < 3; j++) {
        const slash = new T.BoxGeometry(.013, .086, .004).rotateZ(.21 * s);
        part(slash, j ? darkMetal : red, s * (.665 + j * .024), -.074, .004);
      }
      const bank = s * .351;
      slab(darkMetal, bank, -.039, .012, .242, .143, .025, .021);
      slab(black, bank, -.039, .016, .235, .136, .008, .016);
      surface(deck, 'fuse-panel', bank, -.039, .017, .215, .116, 430, 232, false, false, c => {
        c.fillStyle = '#121821';
        c.fillRect(0, 0, 430, 232);
        if (s < 0) {
          c.fillStyle = '#f2ce49'; c.fillRect(28, 16, 197, 50);
          lettering(c, 'MASTER', 126, 43, 36, '#171b22');
          lettering(c, 'FIRE', 319, 43, 36);
          c.strokeStyle = '#e9eded'; c.lineWidth = 6;
          c.beginPath(); c.arc(124, 149, 70, Math.PI, 1.91 * Math.PI); c.stroke();
        } else {
          ['FAN', 'LIGHT', 'RAIN'].forEach((name, i) => lettering(c, name, 81 + i * 134, 43, 33));
        }
      });
      for (const dx of [-.103, .103]) for (const dy of [-.053, .053]) {
        fastener(bank + dx, -.039 + dy, .021);
      }
      if (s < 0) {
        // Removable red isolator key and a guarded fire-system push button.
        const key = bank - .046, fire = bank + .052;
        disc(nickel, key, -.055, .03, .032, .013);
        disc(black, key, -.055, .038, .028, .009);
        const handle = new T.BoxGeometry(.019, .067, .022).rotateZ(-.65);
        part(handle, red, key, -.055, .048);
        disc(red, key, -.055, .06, .016, .02);
        disc(silver, key, -.055, .062, .006, .004);
        ring(red, fire, -.056, .025, .028, .005);
        disc(black, fire, -.056, .028, .023, .013);
        disc(0xfd3821, fire, -.056, .043, .016, .018);
        for (const dx of [-.026, .026]) rod(fire + dx, -.079, .032, -.033, .043, .004, silver);
      } else {
        for (let i = -1; i <= 1; i++) {
          const bx = bank + i * .067;
          disc(darkMetal, bx, -.049, .026, .019, .012);
          disc(black, bx, -.049, .031, .015, .01);
          const by = i === 1 ? -.059 : -.038;
          rod(bx, -.049, .031, by, .057, .005, nickel);
          disc(silver, bx, by, .06, .0075, .012);
          slab(i === 1 ? 0x5b281f : 0x47e9bc, bx, -.085, .021, .024, .006, .005);
        }
        for (const i of [-1, 1]) {
          const bx = bank + i * .0335;
          rod(bx, -.081, .019, -.073, .047, .003, nickel);
          rod(bx, -.073, .047, -.03, .047, .003, silver);
          rod(bx, -.03, .047, -.022, .019, .003, nickel);
        }
      }
    }
  };
})(globalThis);
