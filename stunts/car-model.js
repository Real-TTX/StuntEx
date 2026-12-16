'use strict';

// Detailed bodies are built in metres. Only the wheel pivots use the simulation's
// original model units, so the same steering geometry works in the race and the pit.
(function (root) {
  // Bake rigid parts sharing a finish into one draw call. Steering, wheel
  // rotation and the driver's visibility each keep their own pivot.
  function batchParts(group) {
    const T = root.THREE;
    const batches = new Map();
    for (const part of group.children) {
      const material = part.material;
      if (!batches.has(material)) batches.set(material, { positions: [], normals: [], indices: [] });
      const { positions, normals, indices } = batches.get(material);
      const first = positions.length / 3;
      part.updateMatrix();
      const mesh = part.geometry.applyMatrix4(part.matrix);
      positions.push(...mesh.attributes.position.array);
      normals.push(...mesh.attributes.normal.array);
      for (const n of mesh.index.array) indices.push(first + n);
    }
    group.clear();
    for (const [material, data] of batches) {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(data.positions,3));
      geometry.setAttribute('normal',new T.Float32BufferAttribute(data.normals,3));
      geometry.setIndex(data.indices);
      const part = new T.Mesh(geometry,material);
      part.castShadow = true;
      group.add(part);
    }
  }

  // A single-seater with an open tub, double wishbones and two-element wings.
  function formulaCar(car, environment) {
    const T = root.THREE;
    const scale = root.StuntsPhysics.SCALE;
    const model = new T.Group();
    const body = new T.Group();
    const driver = new T.Group();
    model.add(body, driver);
    model.driver = driver;
    model.scale.setScalar(scale);
    body.scale.setScalar(1 / scale);
    driver.scale.setScalar(1 / scale);
    function finish(color, shiny = false) {
      return new T.MeshPhongMaterial({
        color, specular: shiny ? 0x232323 : 0x070707, shininess: shiny ? 68 : 14,
        side: T.DoubleSide, envMap: shiny && environment || null,
        combine: T.MixOperation, reflectivity: .052,
      });
    }
    const paint = finish(car.livery || 0x1851cf, true);
    const gold = finish(car.livery ? 0x161b29 : 0xffc81c, true);
    const ice = finish(0xe4eeff, true);
    const carbon = finish(0x10121a);
    const black = finish(0x05070a);
    const alloy = finish(0xbabdc0, true);
    const steel = finish(0x3c4655, true);
    const rubber = finish(0x26282a);
    const tail = finish(0xea1717);
    function mesh(geometry, material, x=0,y=0,z=0,group=body) {
      const o = new T.Mesh(geometry, material);
      o.position.set(x,y,z);
      o.castShadow = true;
      group.add(o);
      return o;
    }
    function box(m,x,y,z,w,h,d,angle=0) {
      const part = mesh(new T.BoxGeometry(w,h,d),m,x,y,z);
      part.rotation.x = angle;
      return part;
    }
    function sphere(m,x,y,z,w,h,d,group) {
      const part = mesh(new T.SphereGeometry(1,28,16),m,x,y,z,group);
      part.scale.set(w,h,d);
      return part;
    }
    function strut(m,a,b,r=.016) {
      const start = new T.Vector3(...a), end = new T.Vector3(...b);
      const axis = end.sub(start);
      const bar = mesh(new T.CylinderGeometry(r,r,axis.length(),8), m);
      bar.position.copy(start).addScaledVector(axis,.5);
      bar.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());
    }
    // Rounded profiles sampled down the centreline. Cross-sections are
    // superellipses to give the sidepods flat flanks and a rolled shoulder.
    function hull(m,stations,x=0,exponent=.55) {
      const vertices=[], indices=[], n=32;
      const curve=a=>Math.sign(a)*Math.abs(a)**exponent;
      for (const [z,w,bottom,top] of stations) {
        const first=vertices.length/3;
        for (let i=0;i<n;i++) {
          const a=i*2*Math.PI/n;
          vertices.push(x+w*curve(Math.cos(a)), (top+bottom)/2+(top-bottom)/2*curve(Math.sin(a)), z);
          if (!first) continue;
          const j=first+i, k=first+(i+1)%n;
          indices.push(j-n,k-n,j,k-n,k,j);
        }
      }
      const last=vertices.length/3-n;
      for(let i=1;i<n-1;i++) indices.push(0,i+1,i,last,last+i,last+i+1);
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      mesh(geometry,m);
    }
    hull(paint,[[-2.63,.036,.223,.275],[-2.58,.089,.19,.318],[-2.42,.124,.18,.38],
      [-1.77,.16,.193,.475],[-1.28,.19,.134,.546],[-.65,.304,.094,.605],[-.435,.338,.075,.63]]);
    hull(gold,[[-2.641,.032,.236,.27],[-2.57,.055,.308,.326],[-2.41,.054,.364,.388],
      [-1.75,.058,.466,.482],[-1.28,.062,.54,.555],[-.644,.075,.595,.612],[-.444,.089,.62,.635]]);
    hull(carbon,[[-.55,.32,.073,.25],[.38,.331,.074,.35],[1.84,.182,.13,.342]]);
    hull(paint,[[.399,.309,.115,.85],[.49,.292,.087,.99],[.65,.262,.074,1.08],
      [.87,.218,.088,.975],[1.32,.154,.115,.664],[1.75,.112,.123,.456]],0,.73);
    sphere(black,0,.945,.49,.108,.094,.09);
    sphere(paint,0,.946,.573,.155,.132,.11);
    box(carbon,0,.076,.346,1.512,.048,1.681);
    box(carbon,0,.109,1.51,.92,.061,1.068,-.07);
    box(gold,0,.11,-2.36,1.964,.062,.347,.085);
    box(paint,0,.171,-2.232,1.908,.068,.229,-.208);
    box(ice,0,.227,-2.115,1.833,.042,.118,-.23);
    box(paint,0,.859,1.963,1.31,.069,.349,-.18);
    box(gold,0,.951,2.079,1.31,.06,.17,-.37);
    box(carbon,0,.411,1.857,1.269,.044,.226);
    box(tail,0,.242,2.023,.135,.103,.08);
    model.setBraking = active => tail.emissive.setHex(active ? 0xff2e0d : 0x380400);
    for(const s of [-1,1]) {
      hull(paint,[[-.462,.061,.146,.62],[-.247,.061,.141,.628],[.25,.071,.138,.658],[.462,.097,.132,.789]],s*.285);
      hull(ice,[[-.345,.19,.118,.417],[-.191,.25,.109,.474],[.34,.251,.1,.497],
        [.77,.222,.109,.405],[1.132,.074,.12,.258]],s*.515);
      hull(paint,[[-.348,.178,.261,.429],[-.187,.244,.325,.493],[.345,.251,.326,.51],
        [.758,.21,.25,.423],[1.124,.069,.17,.256]],s*.515);
      box(black,s*.517,.286,-.357,.337,.215,.025);
      box(paint,s*.967,.153,-2.342,.044,.226,.503);
      box(ice,s*.97,.26,-2.3,.049,.03,.383);
      box(carbon,s*.152,.588,1.864,.043,.66,.126,.14);
      box(paint,s*.654,.737,1.979,.036,.514,.492);
      box(ice,s*.661,.724,1.986,.037,.088,.497,.22);
      strut(carbon,[s*.295,.522,-.426],[s*.502,.713,-.507],.015);
      sphere(gold,s*.514,.715,-.51,.113,.055,.064);
      box(carbon,s*.514,.713,-.451,.165,.068,.018);
      box(steel,s*.514,.713,-.44,.152,.056,.008);
      for(const z of [-1.6,1.44]) {
        for(const y of [.178,.362]) {
          for(const d of [-.311,.36]) strut(carbon,[s*.108,y+.044,z+d],[s*.786,y,z],.021);
        }
        strut(steel,[s*.143,.49,z+.188],[s*.816,.131,z],.015);
      }
    }
    // Helmet and visor stay in their own group so they can be hidden from the driver's eye.
    sphere(carbon,0,.533,.111,.261,.223,.345,driver);
    sphere(ice,0,.815,.117,.18,.193,.204,driver);
    sphere(gold,0,.908,.119,.162,.109,.176,driver);
    sphere(black,0,.828,.027,.172,.074,.138,driver);
    sphere(steel,0,.846,.012,.166,.043,.156,driver);
    batchParts(body);
    batchParts(driver);
    model.wheels=[];
    for (const z of [-1.6,1.44]) for(const side of [-1,1]) {
      const pivot = new T.Group();
      pivot.position.set(side*.85/scale,.265/scale,z/scale);
      pivot.front=z<0;
      pivot.scale.setScalar(1/scale);
      const spin=pivot.spin=new T.Group();
      pivot.add(spin);
      spin.scale.x=side;
      const w=z<0?.153:.191;
      const hub=(m,x,r,d)=>mesh(new T.CylinderGeometry(r,r,d,44),m,x,0,0,spin).rotateZ(Math.PI/2);
      const ring=(m,x,r,t)=>mesh(new T.TorusGeometry(r,t,10,44),m,x,0,0,spin).rotateY(Math.PI/2);
      hub(rubber,0,.33,2*w-.052);
      for(const s of [-1,1]) ring(rubber,s*(w-.027),.302,.028);
      // Tread grooves and the inboard sidewall are visible from the open cockpit.
      for (const offset of [-.084,0,.084]) hub(black,offset,.331,.012);
      hub(carbon,-w+.011,.303,.019);
      ring(gold,-w-.001,.273,.005);
      ring(steel,-w-.002,.179,.008);
      hub(black,-w,.164,.013);
      hub(steel,-w-.01,.082,.022);
      hub(black,w-.008,.302,.018);
      ring(gold,w+.005,.272,.006);
      ring(alloy,w+.005,.201,.015);
      hub(steel,w+.008,.145,.012);
      for (let i=0;i<8;i++) {
        const a=i*Math.PI/4;
        const spoke=mesh(new T.BoxGeometry(.022,.172,.033),carbon,w+.021,.107*Math.cos(a),.107*Math.sin(a),spin);
        spoke.rotation.x=a;
      }
      hub(alloy,w+.028,.056,.037);
      hub(gold,w+.048,.033,.016);
      batchParts(spin);
      model.add(pivot);
      model.wheels.push(pivot);
    }
    return model;
  }

  function buildCar(car, environment) {
    if (car.id === 'formula') return formulaCar(car, environment);
    const T = root.THREE;
    const compact = car.id === 'sprint';
    const scale = root.StuntsPhysics.SCALE;
    const model = new T.Group();
    const body = new T.Group();
    const radius = compact ? .32 : .31;
    const hubY = compact ? .275 : .265;
    const hubX = compact ? .86 : .84;
    const axles = compact ? [-1.02, 1.04] : [-1.27, 1.25];
    const front = compact ? -1.68 : -2.16;
    const back = compact ? 1.61 : 2.1;
    const width = compact ? .92 : .959;
    const belt = compact ? .81 : .697;
    const base = car.livery || (compact ? '#00988f' : '#e31409');
    function finish(color, gloss = 22, reflection = 0) {
      const material = new T.MeshPhongMaterial({
        color, shininess: gloss, specular: gloss > 50 ? 0x242424 : 0x090909,
        side: T.DoubleSide,
      });
      if (environment && reflection) {
        material.envMap = environment;
        material.combine = T.MixOperation;
        material.reflectivity = reflection;
      }
      return material;
    }
    const paint = finish(base, 84, .076);
    const trim = finish(0x161b22, 30);
    const black = finish(0x090c13, 8);
    const tire = finish(0x181a1d, 6);
    const glass = finish(0x203646, 56, .19);
    glass.specular.setHex(0x0b0b0b);
    const alloy = finish(0xc8ccd0, 76, .18);
    const steel = finish(0x565960, 48, .1);
    const amber = finish(0xff8411, 54);
    const tail = finish(0xed1717, 62);
    const lamp = finish(0xfff3cd, 66);
    lamp.emissive.setHex(0x82735e);
    const sides = [-1, 1];

    // Batch the body panels by finish instead of allocating one draw call per seam.
    const panels = new Map();
    function face(material, a, b, c, d) {
      if (!panels.has(material)) panels.set(material, []);
      const p = panels.get(material);
      p.push(...a, ...b, ...c);
      if (d) p.push(...a, ...c, ...d);
    }
    function box(material, x, y, z, w, h, depth, angle = 0) {
      const point = (a,b,c) => [x+a*w/2, y+b*h/2*Math.cos(angle)-c*depth/2*Math.sin(angle),
        z+c*depth/2*Math.cos(angle)+b*h/2*Math.sin(angle)];
      for (const s of sides) {
        face(material, point(s,-1,-1),point(s,1,-1),point(s,1,1),point(s,-1,1));
        face(material, point(-1,s,-1),point(1,s,-1),point(1,s,1),point(-1,s,1));
        face(material, point(-1,-1,s),point(-1,1,s),point(1,1,s),point(1,-1,s));
      }
    }
    // Keep vertices shared along the rolled shoulder and roof, but split
    // them from the flat panels, so door seams and bumper edges stay crisp.
    function surface(material, rows, shading) {
      const positions = [], indices = [], colors = [], stride = rows[0].length;
      const skin = material.clone();
      for (const row of rows) {
        for (const point of row) {
          const i = positions.length / 3;
          positions.push(...point);
          const light = shading ? shading(point) : 1;
          colors.push(light,light,light);
          if (i >= stride && i % stride !== 0) {
            indices.push(i-stride-1,i-1,i, i-stride-1,i,i-stride);
          }
        }
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      skin.vertexColors = true;
      const panel = new T.Mesh(geometry,skin);
      panel.castShadow = true;
      body.add(panel);
    }
    const stations = compact
      ? [[front,.78,.62],[-1.629,.854,.673],[-1.53,.91,.719],[-1.34,.946,.766],[-1.02,.961,.805],[-.86,.951,.819],
        [-.53,.923,.817],[.04,.905,.815],[.41,.907,.821],[.72,.943,.835],[1.04,.962,.848],[1.25,.95,.834],
        [1.46,.907,.795],[1.56,.874,.777],[back,.827,.749]]
      : [[front,.789,.377],[-2.13,.836,.42],[-2.08,.88,.462],[-1.8,.95,.557],[-1.51,.971,.669],[-1.42,.978,.684],
        [-1.21,.98,.711],[-1,.971,.721],[-.8,.943,.709],[-.35,.916,.693],[.12,.919,.691],[.52,.953,.707],[.83,.987,.751],
        [1.13,1.005,.787],[1.32,1.01,.793],[1.64,.998,.779],[1.81,.973,.727],[2.015,.925,.691],[back,.861,.654]];
    function section(z) {
      const index = stations.findIndex(p => p[0] >= z);
      const b = stations[index], a = stations[Math.max(0,index-1)];
      const t = (z - a[0]) / (b[0] - a[0] || 1);
      const w = a[1] + t*(b[1]-a[1]), h = a[2] + t*(b[2]-a[2]);
      const dz = Math.min(...axles.map(v=>Math.abs(v-z)));
      const arch = dz < .361 ? hubY + Math.sqrt(.361**2 - dz**2) : .113;
      return { w, h, bottom: Math.max(.114, arch), z };
    }
    const cuts = stations.map(p=>p[0]);
    for (const axle of axles) {
      for (let i=0; i<=20; i++) cuts.push(axle+.36*Math.cos(i*Math.PI/20));
      cuts.push(axle-.364, axle+.364);
    }
    const sections = cuts.sort((a,b)=>a-b).map(section);
    for (const s of sides) {
      const profile = ({ w,h,bottom,z }) => {
        const flare = Math.max(0, 1-Math.min(...axles.map(a=>Math.abs(a-z)))/.61);
        const rise = (compact ? .03 : .048)*flare;
        return [[0,h+.016,z],[s*w*.49,h+.012,z],[s*w*.72,h+rise*.74,z],[s*w*.85,h+rise,z],
          [s*w*.924,h+rise-.006,z],[s*w*.977,h+rise-.031,z],
          [s*w*.994,h-.05,z],[s*w,Math.max(h-.088,bottom+.008),z],
          [s*(w-.016),bottom,z],[s*(w-.14),bottom,z]];
      };
      const rows = sections.map(profile);
      surface(paint,rows.map(row=>row.slice(0,-1)), ([,y])=>.32+.7*Math.min(1,y/belt));
      for (let i=1;i<rows.length;i++) {
        const a=rows[i-1], b=rows[i];
        face(black,a.at(-2),b.at(-2),b.at(-1),a.at(-1));
      }
      for (const edge of [sections[0],sections.at(-1)]) {
        const points=profile(edge);
        for (let k=0;k<points.length-2;k++) face(paint,[0,edge.bottom,edge.z],points[k],points[k+1]);
      }
      // Fender lips follow the wheel openings.
      for (const axle of axles) {
        function arc(i, r) {
          const angle=i*Math.PI/20, z=axle+Math.cos(angle)*r;
          return [s*(section(z).w+.005),hubY+Math.sin(angle)*r,z];
        }
        for (let i=0;i<20;i++) face(compact ? trim : paint, arc(i,.347),arc(i,.37),arc(i+1,.37),arc(i+1,.347));
      }
    }
    box(black,0,.19,0,1.51,.13,back-front-.11);
    const lowFront=compact ? -.94 : -1.05, lowBack=compact ? 1.54 : 1.38;
    const highFront=compact ? -.36 : -.26, highBack=compact ? 1.26 : .62;
    const roof=compact ? 1.342 : 1.138, topWidth=compact ? .665 : .622;
    const lowWidth=compact ? .826 : .834;
    const corner=(s,z,h,w)=>[s*w,h,z];
    const windshield = s => corner(s,lowFront,belt,lowWidth);
    const aPillar = s => corner(s,highFront,roof,topWidth);
    const cPillar = s => corner(s,highBack,roof-.015,topWidth);
    const deck = s => corner(s,lowBack,belt+.015,lowWidth);
    const grid = callback => Array.from({length: 11}, (_,i) =>
      Array.from({length: 21}, (_,j) => callback(i/10,j/10-1)));
    const pane = (front, t, u) => {
      const z0 = front ? lowFront : lowBack, z1 = front ? highFront : highBack;
      const camber = (1-u*u)*Math.sin(t*Math.PI);
      const h0 = belt + (front ? 0 : .015), h1 = roof - (front ? 0 : .015);
      return [u*(lowWidth*(1-t)+topWidth*t), h0*(1-t)+h1*t+.03*camber,
        z0*(1-t)+z1*t+(front ? -1 : 1)*.067*camber];
    };
    for (const front of [true,false]) {
      surface(glass,grid((t,u)=>pane(front,t,u)), ([,y]) => 1.115-.98*(y-belt)/(roof-belt));
    }
    surface(paint,grid((t,u)=>[u*topWidth, roof-.015*t+.064*(1-u*u)*Math.sin(t*Math.PI),
      highFront+t*(highBack-highFront)]));
    box(trim,0,belt+.012,lowFront-.006,2*lowWidth,.027,.049);
    box(trim,0,roof-.015,highFront,2*topWidth,.036,.023);
    for (const x of [-.336,.327]) {
      box(black,x,belt+.035,lowFront+.006,.607,.012,.021);
      box(steel,x,belt+.042,lowFront+.004,.29,.012,.01);
    }
    for (const s of sides) {
      const point=(p,offset)=>[p[0]+s*.005,p[1],p[2]+offset];
      face(glass,windshield(s),aPillar(s),cPillar(s),deck(s));
      face(paint,windshield(s),aPillar(s),point(aPillar(s),.067),point(windshield(s),.073));
      face(paint,deck(s),cPillar(s),point(cPillar(s),-.11),point(deck(s),compact?-.15:-.36));
      const top = compact ? .273 : .375;
      face(trim,corner(s,top,roof,topWidth+.009),corner(s,top+.073,roof,topWidth+.009),
        corner(s,top+.053,belt,lowWidth+.012),corner(s,top-.021,belt,lowWidth+.012));
      box(paint,s*topWidth,roof-.012,(highBack+highFront)/2,.046,.048,highBack-highFront+.028);
      box(trim,s*lowWidth,belt+.006,(lowFront+lowBack)/2,.03,.036,lowBack-lowFront);
      // Mirror stalk, housing, glass and door furniture.
      box(trim,s*.882,belt+.055,-.572,.208,.04,.055);
      box(paint,s*1.001,belt+.105,-.568,.21,.093,.132);
      box(steel,s*1.001,belt+.105,-.497,.176,.065,.016);
      box(trim,s*(width-.014),belt-.126,.29,.035,.038,.16);
      box(trim,s*(width-.028),.154,0,.085,.081,compact?1.26:1.75);
      // Door shut lines and the lower sill follow the curved outer skin.
      const skin = (z,y,offset) => {
        const { h, w } = section(z);
        const taper = Math.max(0, (h-.088-y)/(h-.202));
        return [s*(w-.016*taper+offset),y,z];
      };
      for (const z of compact ? [-.64,.29,.58] : [-.862,.48]) {
        const bottomZ = z - Math.sign(z)*.097;
        const y = section(z).h-.096;
        face(trim,skin(z,y,.004),skin(z+.009,y,.004),
          skin(bottomZ+.009,.199,.004),skin(bottomZ,.199,.004));
      }
      const a = compact ? -.63 : -.88, b = compact ? .65 : .862;
      for (let i=0;i<16;i++) {
        const z0 = a+(b-a)*i/16, z1 = a+(b-a)*(i+1)/16;
        face(trim,skin(z0,.209,.004),skin(z1,.209,.004),skin(z1,.22,.004),skin(z0,.22,.004));
        if (compact) {
          face(trim,skin(z0,.401,.004),skin(z1,.401,.004),skin(z1,.457,.004),skin(z0,.457,.004));
        }
      }
      if (!compact) {
        for (let i=0;i<5;i++) {
          const y=.3+i*.052;
          face(trim,[s*.948,y,.04-i*.066],[s*.972,y,.8],[s*.971,y+.029,.81],[s*.946,y+.029,.016-i*.066]);
        }
      }
    }
    // A wide, slatted front intake, splitter, lamps, side markers and rear fascia.
    const lightY=compact?.481:.294;
    box(trim,0,.118,front+.075,compact?1.65:1.72,.079,.26);
    box(black,0,lightY-.052,front-.013,compact?.9:.748,compact?.19:.115,.039);
    for (let i=-3;i<=3;i++) box(steel,i*.09,lightY-.052,front-.034,.012,compact?.182:.104,.008);
    box(trim,0,.205,back-.032,1.733,.164,.135);
    box(black,0,.46,back+.006,1.616,.223,.048);
    box(alloy,0,.451,back+.034,.39,.122,.022);
    for (const s of sides) {
      const x=compact?.595:.582;
      box(black,s*x,lightY,front-.012,.385,compact?.197:.095,.055);
      box(lamp,s*x,lightY,front-.043,.327,compact?.15:.062,.01);
      box(amber,s*.736,lightY,front-.051,.064,compact?.15:.065,.018);
      box(tail,s*.53,.473,back+.04,.47,.121,.043);
      box(amber,s*.713,.473,back+.066,.102,.107,.012);
      box(lamp,s*.32,.473,back+.067,.07,.092,.012);
      for (let i=0;i<3;i++) box(trim,s*(.42+.088*i),.475,back+.064,.01,.12,.012);
      box(steel,s*.554,.125,back+.043,.166,.089,.129);
      box(black,s*.554,.125,back+.109,.131,.066,.015);
      if (!compact) {
        box(paint,s*.58,.58,-1.839,.371,.038,.328,-.324);
        box(trim,s*.58,.582,-1.839,.383,.017,.336,-.324);
        box(trim,s*.619,.777,1.841,.057,.237,.135);
      }
    }
    if (!compact) {
      for (let i=0;i<4;i++) {
        box(trim,0,.704+i*.004,-1.406+.044*i,.627,.019,.027,-.13);
      }
      box(amber,0,.486,-2.059,.082,.017,.089,-.33);
      box(paint,0,.908,1.896,1.813,.065,.247,.053);
      for (let i=0;i<5;i++) box(trim,0,.759-i*.006,1.436+i*.081,1.135,.035,.049);
    } else {
      box(paint,0,roof+.013,1.31,1.49,.045,.211);
      for (const s of sides) {
        const accent = .218*s;
        for (let k=0;k<sections.length-1;k++) {
          const a=sections[k], b=sections[k+1];
          if (b.z>lowFront) break;
          face(alloy,[accent-.052,a.h+.018,a.z],[accent+.052,a.h+.018,a.z],
            [accent+.052,b.h+.018,b.z],[accent-.052,b.h+.018,b.z]);
        }
      }
    }
    for (const [material, vertices] of panels) {
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      // Darker rocker panels and a graduated tint at the upper edge of the glass.
      if (material === glass || material === paint) {
        const colors = [];
        for (let i=0;i<vertices.length;i+=3) {
          const y = vertices[i+1];
          const value = material === glass
            ? 1.1 - .98*Math.max(0,(y-belt)/(roof-belt))
            : .33 + .73*Math.min(1, Math.max(0, y/belt));
          colors.push(value,value,value);
        }
        geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
        material.vertexColors = true;
      }
      geometry.computeVertexNormals();
      const mesh=new T.Mesh(geometry,material);
      mesh.castShadow = true;
      body.add(mesh);
    }
    model.add(body);
    const wheelParts = new T.Group();
    function part(geometry, material, x=0) {
      const mesh=new T.Mesh(geometry,material);
      mesh.position.x=x;
      wheelParts.add(mesh);
      return mesh;
    }
    // Faces point outwards along +X. The complete wheel is mirrored for the left side.
    const cylinder=(r,depth,material,x)=>part(new T.CylinderGeometry(r,r,depth,40),material,x).rotateZ(Math.PI/2);
    const ring=(r,tube,material,x)=>part(new T.TorusGeometry(r,tube,8,40),material,x).rotateY(Math.PI/2);
    cylinder(radius,.213,tire,0).castShadow=true;
    ring(radius-.024,.022,tire,.097);
    ring(radius-.056,.005,trim,.109);
    cylinder(.222,.019,steel,.108);
    cylinder(.201,.021,black,.112);
    ring(.206,.012,alloy,.122);
    cylinder(.152,.016,steel,.119);
    const spokes=compact?8:5;
    for(let i=0;i<spokes;i++) {
      const a=i*2*Math.PI/spokes;
      const spoke=part(new T.BoxGeometry(.035,.183,compact?.027:.048),alloy);
      spoke.rotation.x=a+.14;
      spoke.position.set(.138,.111*Math.cos(a),.111*Math.sin(a));
    }
    cylinder(.063,.036,alloy,.144);
    cylinder(.038,.039,trim,.148);
    batchParts(wheelParts);
    model.wheels=[];
    for(const z of axles) for(const side of sides) {
      const pivot = new T.Group();
      pivot.position.set(side*hubX/scale,hubY/scale,z/scale);
      pivot.front=z<0;
      pivot.spin = wheelParts.clone();
      pivot.spin.scale.x=side;
      pivot.add(pivot.spin);
      model.add(pivot);
      model.wheels.push(pivot);
      pivot.scale.setScalar(1/scale);
    }
    body.scale.setScalar(1/scale);
    model.scale.setScalar(scale);
    model.setBraking = active => tail.emissive.setHex(active ? 0xf21e08 : 0x320300);
    return model;
  }
  root.StuntExCarModel = buildCar;
})(window);
