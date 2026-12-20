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

  // The number travels with the driver, even when the entire grid picks
  // one model. Locations are measured on the doors and rear plate recess,
  // except on the single-seater, where the rear wing carries all three.
  const racePanels = {
    // door z, y, width, height; rear z, y, width, height
    apex:      [-.353,.434,.46,.312, 2.152,.455,.45,.203],
    sprint:    [-.196,.478,.47,.322, 1.662,.455,.45,.203],
    rally:     [-.272,.499,.47,.313, 1.866,.6,.579,.211],
    muscle:    [-.211,.465,.52,.362, 2.31,.501,.537,.238],
    turbo:     [-.468,.417,.44,.288, 2.18,.484,.559,.254],
    roadster:  [-.103,.408,.432,.28, 1.912,.369,.412,.192],
    prototype: [-.385,.357,.413,.247, 2.405,.365,.54,.226],
    formula:   [1.971,.749,.39,.244, 2.169,.89,.549,.203]
  };
  function raceNumbers(car,face,section,paint,ink,white) {
    // The four drivers use repeated digits from 11 through 44.
    const digit=car.number % 10;
    const panel=racePanels[car.id];
    if(!digit || !panel) return;
    const [z,y,w,h,rear,cy,cw,ch]=panel;
    // Keep every stroke on the same plane, including across a curved door.
    const near=section ? section(z-w*.5).w : .678;
    const far=section ? section(z+w*.5).w : .678;
    const gap=car.id==='prototype'?.027:.01;
    for (const side of [-1,0,1]) {
      // Local axes point right and up as seen from outside the car. Offset
      // the print from the backing by millimetres to avoid coplanar faces.
      function point(u,v,depth) {
        u+=v*.078;
        if(!side) return [cw*u,cy+ch*v,rear+depth];
        const along=z-side*w*u;
        const offset=near+(far-near)*(.5-side*u)+gap;
        return [side*(offset+depth),y+h*v,along];
      }
      function stripe(m,x0,x1,y0,y1,d=.004) {
        face(m,point(x0,y0,d),point(x1,y0,d),point(x1,y1,d),point(x0,y1,d));
      }
      stripe(ink,-.5,.5,-.5,.5,0);
      for (const s of [-1,1]) {
        stripe(paint,s*.353,s*.478,-.441,.441);
        stripe(white,s*.283,s*.309,-.441,.441);
      }
      for(const x of [-.107,.107]) {
        const mark=(a,b,c,d)=>stripe(white,x+a,x+b,c,d);
        if(digit===1) {
          mark(-.027,.041,-.358,.358);
          mark(-.073,-.027,.187,.31);
        } else {
          mark(-.085,.085,-.061,.061);
          mark(.024,.085,.061,.358);
          if(digit===4) mark(-.085,-.024,.061,.358);
          else {
            mark(-.085,.024,.244,.358);
            mark(-.085,.085,-.358,-.244);
          }
          if(digit===2) mark(-.085,-.024,-.244,-.061);
          else mark(.024,.085,digit===4?-.358:-.244,-.061);
        }
      }
    }
  }

  // The pit supplies its own reflection map. On track, sample a small shared
  // horizon so the highlights move as a car banks or turns under the camera.
  let raceSky;
  function trackReflections(T) {
    if (raceSky) return raceSky;
    const size = 64;
    const bands = [[-1,0x10121a],[-.2,0x343448],[-.04,0x555361],[0,0x1e2331],
      [.04,0x403f4d],[.065,0xffdbac],[.14,0xffefd7],[.32,0xabc9ed],[.78,0x5475a8],[1,0x294575]];
    const faces = Array.from({length:6}, (_, side) => {
      const pixels = new Uint8Array(size*size*4);
      for (let i=0;i<size*size;i++) {
        const x=((i%size)+.5)*2/size-1, y=1-(Math.floor(i/size)+.5)*2/size;
        const h=(side===2 ? 1 : side===3 ? -1 : y)/Math.hypot(x,y,1);
        const j=bands.findIndex(row=>row[0]>=h);
        const [low,a]=bands[j-1], [high,b]=bands[j], t=(h-low)/(high-low);
        for (let k=0;k<3;k++) {
          const shift=16-k*8;
          pixels[i*4+k]=((a>>shift)&255)*(1-t)+((b>>shift)&255)*t;
        }
        pixels[i*4+3]=255;
      }
      return new T.DataTexture(pixels,size,size);
    });
    raceSky=new T.CubeTexture(faces);
    raceSky.format=T.RGBAFormat;
    raceSky.needsUpdate=true;
    return raceSky;
  }

  // Geometric model badges use the same material batches as the body.
  // The drivers' numbered panels occupy this recess instead in a rival car.
  const badgeLetters = {
    G:[7,4,5,5,7], T:[7,2,2,2,2], R:[7,5,7,6,5], S:[7,4,7,1,7],
    V:[5,5,5,5,2], P:[7,5,7,4,4], 1:[2,6,2,2,7], 2:[7,1,7,4,7],
    7:[7,1,2,2,2], 8:[7,5,7,5,7]
  };
  function rearBadge(id, {box,face}, {paint,steel,black,lamp}) {
    const mark={apex:'GT',sprint:'RS',rally:'27',muscle:'V8',turbo:'VT',roadster:'S',prototype:'P1'}[id];
    const [,,,,z,y,w,h]=racePanels[id];
    box(steel,0,y,z-.013,w,h*.87,.027);
    box(black,0,y,z+.003,w-.018,h*.77,.008);
    const point=(u,v)=>[w*(u+.045*v),y+h*v,z+.012];
    const strip=(mat,l,r,b,t)=>face(mat,point(l,b),point(r,b),point(r,t),point(l,t));
    for (const sign of [-1,1]) {
      strip(paint,sign*.314,sign*.423,-.29,.29);
      strip(lamp,sign*.255,sign*.283,-.29,.29);
    }
    for (let i=0;i<mark.length;i++) {
      const x=(i-(mark.length-1)/2)*.24;
      badgeLetters[mark[i]].forEach((bits,row)=>{
        for(let col=0;col<3;col++) if(bits & (4>>col)) {
          const left=x+(col-1.5)*.056, top=.275-row*.11;
          strip(lamp,left,left+.056,top-.11,top);
        }
      });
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
    paint.color.multiplyScalar(.84);
    const gold = finish(car.livery ? 0x161b29 : 0xffc81c, true);
    const ice = finish(0xe4eeff, true);
    const carbon = finish(0x10121a);
    const black = finish(0x05070a);
    const alloy = finish(0xbabdc0, true);
    const steel = finish(0x3c4655, true);
    const rubber = finish(0x26282a);
    const tail = finish(0xb51019);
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
    // Narrow skid plank, wear blocks and channels under the rear diffuser.
    box(black,0,.048,.347,.286,.012,1.66);
    for (const z of [-.38,.33,1.03]) box(steel,0,.039,z,.201,.008,.102);
    for (const s of [-1,1]) {
      box(black,s*.57,.046,.33,.041,.016,1.54);
      for (const x of [.16,.37]) box(steel,s*x,.065,1.58,.018,.036,.86,-.07);
    }
    box(gold,0,.11,-2.36,1.964,.062,.347,.085);
    box(paint,0,.171,-2.232,1.908,.068,.229,-.208);
    box(ice,0,.227,-2.115,1.833,.042,.118,-.23);
    box(paint,0,.859,1.963,1.31,.069,.349,-.18);
    box(car.livery?paint:gold,0,.951,2.079,1.31,.06,.17,-.37);
    if (car.livery) {
      box(paint,0,.89,2.126,1.307,.188,.072);
      const print=(material,a,b,c,d)=>{
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...d],3));
        g.setIndex([0,1,2,0,2,3]);
        g.computeVertexNormals();
        mesh(g,material);
      };
      raceNumbers(car,print,null,paint,black,ice);
    }
    box(carbon,0,.411,1.857,1.269,.044,.226);
    // Recessed rain light and the heat shield below the wing.
    box(steel,0,.242,2.01,.174,.14,.08);
    box(black,0,.242,2.05,.158,.126,.012);
    for (const y of [.205,.242,.279]) box(tail,0,y,2.061,.132,.026,.01);
    model.setBraking = active => tail.emissive.setHex(active ? 0xff441c : 0x190100);
    model.setBraking(false);
    for(const s of [-1,1]) {
      hull(paint,[[-.462,.061,.146,.62],[-.247,.061,.141,.628],[.25,.071,.138,.658],[.462,.097,.132,.789]],s*.285);
      hull(car.livery?paint:ice,[[-.345,.19,.118,.417],[-.191,.25,.109,.474],[.34,.251,.1,.497],
        [.77,.222,.109,.405],[1.132,.074,.12,.258]],s*.515);
      hull(paint,[[-.348,.178,.261,.429],[-.187,.244,.325,.493],[.345,.251,.326,.51],
        [.758,.21,.25,.423],[1.124,.069,.17,.256]],s*.515);
      box(black,s*.517,.286,-.357,.337,.215,.025);
      box(paint,s*.967,.153,-2.342,.044,.226,.503);
      box(ice,s*.97,.26,-2.3,.049,.03,.383);
      box(carbon,s*.152,.588,1.864,.043,.66,.126,.14);
      box(steel,s*.151,.136,1.867,.026,.143,.362,-.07);
      box(carbon,s*.346,.13,1.863,.022,.126,.368,-.07);
      if(!car.livery) {
        box(carbon,s*.433,.889,2.135,.418,.027,.02);
        box(ice,s*.574,.89,2.149,.092,.017,.01);
      }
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
    sphere(car.livery?paint:gold,0,.908,.119,.162,.109,.176,driver);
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

  // Coachwork stations give z, half-width, bonnet height and the height over
  // the wheels. A separate shoulder keeps the racing noses low between arches.
  // Cabin coordinates describe the windscreen, roof and rear glass in order.
  const bodies = {
    rally: {
      paint:0xf1f5fa, accent:0x1556ca, radius:.33, hubX:.845, axles:[-1.18,1.19],
      belt:.846, roof:1.393, cabin:[-.995,-.434,1.029,1.66,.814,.669],
      spokes:10, rim:.212, tread:1, sill:.145,
      stations:[[-1.87,.776,.621],[-1.842,.844,.669],[-1.72,.921,.723],
        [-1.52,.953,.752,.793],[-1.18,.965,.8,.835],[-.82,.931,.838,.856],
        [-.53,.909,.856],[-.05,.904,.86],[.53,.916,.866],[.899,.95,.882],
        [1.19,.965,.883],[1.53,.949,.871],[1.756,.876,.825],[1.8,.78,.79]]
    },
    muscle: {
      paint:0xf26a18, accent:0x171a20, radius:.347, hubX:.855, axles:[-1.49,1.35],
      belt:.786, roof:1.221, cabin:[-.853,-.176,.701,1.85,.842,.659],
      spokes:5, rim:.202, tread:1.17, sill:.133,
      stations:[[-2.46,.86,.621],[-2.425,.947,.68],[-2.29,.975,.71,.735],
        [-1.8,.993,.735,.784],[-1.49,1,.756,.806],[-1.27,.991,.77,.802],
        [-.91,.956,.792],[-.26,.939,.786],[.48,.943,.787],[.94,.979,.826],
        [1.35,1,.857],[1.706,.991,.842],[2.12,.956,.766],[2.26,.905,.727]]
    },
    turbo: {
      paint:0x783bcc, accent:0x1b1728, radius:.324, hubX:.878, axles:[-1.31,1.34],
      belt:.618, roof:1.008, cabin:[-1.271,-.292,.416,1.1,.775,.565],
      spokes:7, rim:.236, tread:1.22, sill:.107,
      stations:[[-2.26,.829,.234],[-2.221,.912,.31],[-2.08,.981,.378,.42],
        [-1.824,.993,.47,.578],[-1.61,1.007,.511,.659],[-1.31,1.015,.578,.731],
        [-1.06,1.001,.625,.719],[-.68,.931,.647,.667],[.02,.919,.659],
        [.525,.969,.708],[1.03,1.024,.768],[1.34,1.035,.804],[1.74,1.028,.77],
        [2.023,.986,.722],[2.14,.93,.675]]
    },
    roadster: {
      paint:0x0b9760, accent:0x9e5429, radius:.304, hubX:.762, axles:[-1.21,1.13],
      belt:.683, roof:1.113, cabin:[-.676,-.235,.62,1.07,.73,.664],
      spokes:12, rim:.191, tread:.89, sill:.128,
      stations:[[-1.905,.595,.39],[-1.869,.704,.453,.489],[-1.78,.799,.512,.571],
        [-1.63,.842,.568,.646],[-1.42,.875,.604,.691],[-1.21,.887,.635,.726],
        [-.96,.873,.677,.731],[-.672,.824,.703,.71],[-.27,.811,.651],[.22,.805,.646],
        [.58,.838,.693],[.92,.871,.724],[1.13,.887,.75],[1.42,.872,.719],
        [1.7,.825,.655],[1.809,.771,.592],[1.865,.656,.523]]
    },
    prototype: {
      paint:0xf2f0e9, accent:0xd51f32, radius:.339, hubX:.851, axles:[-1.46,1.37],
      belt:.527, roof:.978, cabin:[-1.023,-.247,.403,1.421,.576,.397],
      spokes:9, rim:.224, tread:1.34, sill:.089,
      stations:[[-2.34,.807,.179,.214],[-2.28,.938,.203,.269],[-2.135,.986,.262,.438],
        [-1.926,1.011,.293,.578],[-1.746,1.02,.35,.684],[-1.46,1.02,.397,.76],
        [-1.171,1.014,.476,.708],[-.94,.99,.548,.622],[-.576,.97,.56,.52],
        [.123,.97,.533,.495],[.713,.981,.567,.606],[1.061,1.01,.57,.694],
        [1.37,1.02,.605,.765],[1.795,1.012,.589,.673],[2.18,.977,.568,.612],[2.39,.935,.5,.534]]
    }
  };

  function coachwork(id, shape, palette, tools) {
    const {paint,accent,trim,black,glass,alloy,steel,amber,tail,lamp}=palette;
    const {box,face,surface,racing}=tools;
    const {stations,cabin,axles,radius,sill,belt,roof}=shape;
    const [wind,header,roofEnd,deck,base,top]=cabin;
    const front=stations[0][0], back=stations.at(-1)[0];
    const rally=id==='rally', muscle=id==='muscle', turbo=id==='turbo';
    const open=id==='roadster', proto=id==='prototype';
    const sides=[-1,1], hub=radius-.045, cut=radius+.049;
    const mix=(a,b,t)=>a+(b-a)*t;
    const range=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
    const grid=(fn,n=12)=>range(n,t=>range(n,u=>fn(t,2*u-1)));
    function section(z) {
      const i=stations.findIndex(row=>row[0]>=z);
      const b=stations[i<0?stations.length-1:i], a=stations[Math.max(0,i-1)];
      const t=i<0?1:(z-a[0])/(b[0]-a[0]||1);
      const w=mix(a[1],b[1],t), h=mix(a[2],b[2],t), f=mix(a[3]??a[2],b[3]??b[2],t);
      const d=Math.min(...axles.map(a=>Math.abs(a-z)));
      const bottom=d<=cut?hub+Math.sqrt(Math.max(0,cut*cut-d*d)):sill;
      return {z,w,h,f:Math.max(f,bottom+.041),bottom};
    }
    const cuts=new Set(stations.map(a=>a[0]));
    for (const axle of axles) {
      for (const dz of range(24,t=>cut*Math.cos(t*Math.PI))) cuts.add(axle+dz);
      for (const s of sides) cuts.add(axle+s*(cut+.004));
    }
    const sections=[...cuts].sort((a,b)=>a-b).map(section);
    const bonnet=proto?.42:.51;
    const shoulder=proto?.711:open?.771:.829;
    function profile({z,w,h,f,bottom},s) {
      const edge=Math.max(bottom+.004,f-(muscle?.048:open?.112:.083));
      return [[0,h+.012,z],[s*w*bonnet,h,z],[s*w*(bonnet+.107),mix(h,f,proto?.073:.537),z],
        [s*w*shoulder,f,z],[s*w*.916,f-.006,z],[s*w*.976,mix(f,edge,.314),z],
        [s*w,edge,z],[s*w,mix(edge,bottom,.73),z],[s*(w-.027),bottom,z],[s*(w-.172),bottom,z]];
    }
    function bar(mat,a,b,r=.016,n=8){
      const T=root.THREE, delta=new T.Vector3(...b).sub(new T.Vector3(...a));
      const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
      const pts=range(n,t=>new T.Vector3(r*Math.cos(t*2*Math.PI),0,r*Math.sin(t*2*Math.PI)).applyQuaternion(q).toArray());
      const add=(a,b)=>a.map((v,i)=>v+b[i]);
      for(let i=0;i<n;i++) {
        const c=add(a,pts[i]),d=add(a,pts[i+1]),e=add(b,pts[i+1]),f=add(b,pts[i]);
        face(mat,c,d,e,f); face(mat,a,d,c); face(mat,b,f,e);
      }
    }
    function light(mat,x,y,z,r,depth=.04) {
      const sign=Math.sign(z);
      bar(black,[x,y,z],[x,y,z+depth*sign],r+.025,24);
      bar(alloy,[x,y,z+depth*sign],[x,y,z+(depth+.013)*sign],r+.011,24);
      bar(mat,[x,y,z+(depth+.013)*sign],[x,y,z+(depth+.022)*sign],r,24);
      if(mat===tail) {
        const rim=z+depth+.022;
        // Twin annular lamps on the Vela, a smaller chrome boss on the Lido.
        bar(trim,[x,y,rim],[x,y,rim+.006],r*(turbo?.62:.47),16);
        bar(turbo?tail:alloy,[x,y,rim+.006],[x,y,rim+.011],r*(turbo?.37:.25),16);
      }
    }
    // Clip the side graphics to each body station so they wrap around the
    // waistline without a flat plate sticking out between the wheel arches.
    function sidePanel(mat,s,polygon,lift=.006) {
      function clip(points,z,dir) {
        const out=[];
        let a=points.at(-1);
        for(const b of points) {
          const inside=p=>dir*(p[0]-z)>=0;
          if(inside(a)!==inside(b)) out.push([z,mix(a[1],b[1],(z-a[0])/(b[0]-a[0]))]);
          if(inside(b)) out.push(b);
          a=b;
        }
        return out;
      }
      const zs=polygon.map(p=>p[0]), near=Math.min(...zs), far=Math.max(...zs);
      for(let i=1;i<stations.length;i++) {
        const start=stations[i-1][0], end=stations[i][0];
        if(start>=far||end<=near) continue;
        const patch=clip(clip(polygon,start,1),end,-1);
        const line=patch.map(([z,y])=>[s*(section(z).w+lift),y,z]);
        for(let k=2;k<line.length;k++) face(mat,line[0],line[k-1],line[k]);
      }
    }
    function headlight(s,z0,z1) {
      const corner=(z,k,u,lift)=>{
        const row=profile(section(z),s);
        const p=row[k].map((v,i)=>mix(v,row[k+1][i],u));
        p[1]+=lift;
        return p;
      };
      const band=(mat,z,w,edge,lift)=>{
        const zs=[z,...sections.filter(p=>p.z>z&&p.z<z+w).map(p=>p.z),z+w];
        for(let i=1;i<zs.length;i++) {
          const u=zs[i-1],v=zs[i];
          for(const k of proto?[3]:[1,2]) {
            const a=k===2?0:edge, b=k===1?1:1-edge;
            face(mat,corner(u,k,a,lift),corner(u,k,b,lift),corner(v,k,b,lift),corner(v,k,a,lift));
          }
        }
      };
      band(black,z0,z1-z0,0,.009);
      for(const t of proto?[.17,.43,.69]:[.16,.5]) band(lamp,mix(z0,z1,t),.039,.1,.015);
    }
    // Longitudinal stripes follow the bonnet and deck rather than intersecting them.
    function stripe(mat,x,w,near,far){
      const rows=[section(near),...sections.filter(a=>a.z>near&&a.z<far),section(far)];
      const at=({z,h,w},px)=>[px,h+.017-.012*Math.abs(px)/(w*bonnet),z];
      for(let i=1;i<rows.length;i++){
        const a=rows[i-1],b=rows[i];
        face(mat,at(a,x-w/2),at(a,x+w/2),at(b,x+w/2),at(b,x-w/2));
      }
    }
    function wing(y,z,w,depth,support) {
      for(const s of sides) {
        box(trim,s*support,(y+.51)/2,z-.027,.052,y-.495,.166,.188);
        box(proto?accent:paint,s*w,y+.012,z,.033,.178,depth+.049,-.08);
      }
      box(proto&&!racing?black:paint,0,y,z,w*2,.051,depth,-.115);
      box(trim,0,y+.024,z+depth*.46,w*2,.032,.024);
    }

    for (const s of sides) {
      const rows=sections.map(p=>profile(p,s));
      surface(paint,rows.map(row=>row.slice(0,-1)),([,y])=>.35+.68*Math.min(1,y/belt));
      for(let i=1;i<rows.length;i++){
        const a=rows[i-1], b=rows[i];
        face(black,a[8],b[8],b[9],a[9]);
        if(proto) {
          const up=p=>[p[0],p[1]+.006,p[2]];
          face(accent,up(a[3]),up(b[3]),up(b[4]),up(a[4]));
        }
      }
      for(const row of [rows[0],rows.at(-1)]){
        for(let i=0;i<8;i++) face(paint,[0,sill,row[0][2]],row[i],row[i+1]);
      }
      for(const axle of axles){
        const edge=(t,r)=>{
          const z=axle+Math.cos(t*Math.PI)*r;
          return [s*(section(z).w+.004),hub+Math.sin(t*Math.PI)*r,z];
        };
        const rim=rally?trim:proto?accent:paint;
        for(let i=0;i<24;i++) {
          const u=i/24,v=(i+1)/24;
          face(rim,edge(u,cut-.008),edge(v,cut-.008),edge(v,cut+.021),edge(u,cut+.021));
        }
      }
      const z0=axles[0]+cut+.022, z1=axles[1]-cut-.022;
      box(turbo||proto?black:rally?accent:open?alloy:trim,s*(section(0).w-.038),sill+.004,
        (z0+z1)/2,.115,.068,z1-z0);
      if(!proto) {
        for(const z of [z0+.078,z1-(turbo?.57:rally?.36:.217)]) {
          const h=section(z).f-.102;
          sidePanel(trim,s,[[z,h],[z+.011,h],[z-.052,sill+.04],[z-.063,sill+.04]]);
        }
        const z=z1-(turbo?.69:rally?.472:.347);
        box(muscle||open?alloy:trim,s*section(z).w,section(z).f-.16,z,.032,.034,.14);
      }
    }

    const cowlZ=wind+.026;
    const cowl=section(cowlZ);
    const paneBase=(isFront,u)=>{
      const p=isFront?cowl:section(deck);
      return [u*base,mix(p.h,p.f,u*u)+.003,isFront?cowlZ:deck];
    };
    const screen=(isFront,t,u)=>{
      const low=paneBase(isFront,u), z=isFront?header:roofEnd;
      const round=(1-u*u)*Math.sin(t*Math.PI)*(proto?.094:.037);
      return [u*mix(base,top,t),mix(low[1],roof+.031*(1-u*u),t)+round*.46,
        mix(low[2],z,t)+round*(isFront?-1:1)];
    };
    const lid=(t,u)=>[u*top,roof+(1-u*u)*(.031+.018*Math.sin(Math.PI*t)),mix(header,roofEnd,t)];
    const tint=([,y])=>1.2-.84*Math.max(0,(y-belt)/(roof-belt));
    for(const direction of open?[true]:[true,false]) {
      const corners=(t,u)=>screen(direction,t,u);
      const pane=open?Object.assign(glass.clone(),{transparent:true,opacity:.57,depthWrite:false}):glass;
      surface(pane,grid(corners),tint);
      for(const s of sides) {
        const a=corners(0,s), b=corners(1,s);
        bar(proto?black:open?alloy:paint,a,b,proto?.032:.029);
        bar(trim,corners(.014,.974*s),corners(.981,.974*s),.012);
        if(direction) bar(trim,corners(.062,s*.84),corners(.023,s*.053),.012);
      }
    }
    function ball(mat,x,y,z,w,h,d){
      surface(mat,range(10,t=>range(16,u=>[
        x+w*Math.cos(u*2*Math.PI)*Math.sin(t*Math.PI),y+h*Math.cos(t*Math.PI),
        z+d*Math.sin(u*2*Math.PI)*Math.sin(t*Math.PI)])));
    }
    if(!open) {
      surface(proto?accent:paint,grid(lid));
      for(const s of sides) {
        const a=screen(true,0,s), b=screen(true,1,s);
        const c=screen(false,1,s), d=screen(false,0,s);
        const shoulder=[s*base,belt-.04,header], end=[s*base,belt-.04,roofEnd];
        face(paint,a,shoulder,end,d);
        face(glass,a,b,c,d);
        bar(proto?black:paint,b,c,.035);
        bar(trim,a,d,.018);
        const split=rally?.666:muscle?.698:.705;
        const divider=a.map((v,i)=>mix(v,d[i],split));
        bar(trim,divider,b.map((v,i)=>mix(v,c[i],split)),rally?.042:.028);
        const rear=d.map((v,i)=>mix(v,a[i],rally?.089:muscle?.199:.117));
        rear[0]+=s*.009;
        face(proto?black:paint,rear,[d[0]+s*.011,d[1]-.021,d[2]+.021],[c[0]+s*.012,roof,c[2]+.022]);
        if(muscle){
          for(let k=0;k<12;k++) {
            const up=(t,u)=>{ const p=lid(t,u*s); p[1]+=.004; return p; };
            face(accent,up(k/12,.058),up((k+1)/12,.058),up((k+1)/12,.461),up(k/12,.461));
          }
        }
      }
    } else {
      // Open cockpit with leather seat bolsters, a centre tunnel and two hoops.
      for(let i=0;i<12;i++) bar(alloy,screen(true,1,i/6-1),screen(true,1,(i+1)/6-1),.023);
      box(black,0,.689,.271,1.396,.065,1.173);
      box(trim,0,.769,-.235,1.376,.138,.212);
      box(accent,0,.741,.285,.155,.091,.922);
      for(const s of sides){
        const x=s*.357;
        box(accent,s*.691,.692,.278,.047,.061,1.155);
        box(accent,x,.826,.571,.493,.364,.152,-.139);
        box(accent,x,.984,.608,.254,.198,.16,-.139);
        for(const offset of sides) {
          box(accent,x+offset*.212,.828,.497,.082,.301,.138,-.139);
          bar(alloy,[x+offset*.194,.719,.728],[x+offset*.194,.982,.728],.034);
        }
        const hoop=t=>[x+.194*Math.cos(Math.PI*t),.982+.157*Math.sin(Math.PI*t),.728];
        for(let i=0;i<10;i++) bar(alloy,hoop(i/10),hoop((i+1)/10),.034);
      }
      ball(trim,-.357,.828,.343,.215,.173,.153);
      ball(alloy,-.357,1.007,.339,.146,.154,.151);
      ball(glass,-.357,1.029,.254,.145,.058,.103);
      box(black,0,.761,.847,1.205,.122,.208,-.133);
      const wheel=t=>[-.357+.154*Math.cos(t*2*Math.PI),.844+.146*Math.sin(t*2*Math.PI),-.053-.044*Math.sin(t*2*Math.PI)];
      for(let i=0;i<18;i++) bar(trim,wheel(i/18),wheel((i+1)/18),.017);
      for(const t of [0,.5,.75]) bar(alloy,[-.357,.844,-.053],wheel(t),.012);
    }
    for(const s of sides){
      const z=proto?-.665:wind+.344;
      const x=section(z).w;
      const h=proto?.715:section(z).f+.066;
      bar(trim,[s*base,h-.081,z+.046],[s*(x+.03),h,z],.021);
      box(proto||rally?accent:open?alloy:paint,s*(x+.049),h,z,.181,.094,.127);
      box(steel,s*(x+.049),h,z+.069,.148,.066,.015);
    }
    // A recessed lower intake and lip follow the local nose width.
    const nose=stations[0][1], splitter=proto?.98:nose+.014;
    box(trim,0,sill,front+.075,2*splitter,.047,.21);
    box(black,0,sill+.085,front-.005,proto?1.18:open?.851:.799,proto?.083:.113,.025);
    box(black,0,sill+.051,back-.032,1.562,.117,.088);
    for(const s of sides){
      const z=proto?back-.015:back+.006;
      bar(steel,[s*.554,sill+.037,z-.11],[s*.554,sill+.037,z+.073],.064,16);
      bar(black,[s*.554,sill+.037,z+.072],[s*.554,sill+.037,z+.077],.048,16);
    }

    if(rally) {
      stripe(accent,0,.351,front,cowlZ);
      box(accent,0,1.451,.013,.444,.087,.427,.051);
      box(black,0,1.458,-.201,.364,.052,.025);
      box(black,0,.515,front-.013,1.55,.208,.043);
      box(accent,0,.316,front-.008,1.672,.082,.056);
      box(accent,0,.444,back+.015,1.59,.131,.054);
      box(trim,0,.602,back+.024,.557,.142,.028);
      box(accent,0,1.315,1.296,1.48,.053,.248,-.124);
      box(trim,0,1.31,1.424,.485,.055,.015);
      box(tail,0,1.31,1.436,.431,.027,.014);
      bar(trim,[.12,.876,1.644],[-.356,.993,1.551],.013);
      bar(black,[-.052,.925,1.618],[-.565,1.046,1.48],.016);
      box(trim,0,.426,back+.045,1.344,.017,.011);
      for (const s of sides){
        box(trim,s*.617,1.273,1.235,.055,.116,.164,.1);
        box(lamp,s*.574,.531,front-.047,.343,.118,.043);
        box(amber,s*.764,.528,front-.048,.057,.123,.04);
        for(const x of [.122,.364]) light(lamp,s*x,.414,front-.028,.09,.121);
        box(trim,s*.607,.656,back+.008,.311,.237,.038);
        for(const y of [.68,.734]) box(tail,s*.606,y,back+.034,.275,.04,.027);
        box(amber,s*.676,.596,back+.034,.131,.076,.027);
        box(lamp,s*.535,.596,back+.034,.106,.076,.027);
        box(accent,s*.849,.136,axles[1]+.374,.214,.214,.04,-.141);
        for(let i=0;i<4;i++) box(black,s*.347,.766+i*.009,-1.435+.062*i,.152,.014,.028,-.101);
        sidePanel(accent,s,[[-.766,.26],[-.751,.157],[.776,.157],[.776,.262]]);
        sidePanel(accent,s,[[-.038,.246],[.776,.246],[.772,.736],[.611,.736]]);
        sidePanel(accent,s,[[-.172,.306],[-.083,.306],[.482,.738],[.393,.738]]);
        sidePanel(accent,s,[[-.755,.703],[-.755,.314],[-.681,.314],[-.449,.703]]);
        if(racing) continue;
        // A two-digit door number, made from the same painted strips as the livery.
        const number=points=>sidePanel(trim,s,points.map(([z,y])=>[s<0?z:-.544-z,y]),.012);
        for(const z of [-.406,-.261]) {
          number([[z,.644],[z,.614],[z+.123,.614],[z+.123,.644]]);
          number([[z+.093,.617],[z+.123,.617],[z+.103,.522],[z+.074,.522]]);
        }
        for(const y of [.496,.393]) number([[-.406,y],[-.283,y],[-.283,y+.032],[-.406,y+.032]]);
        number([[-.406,.412],[-.377,.412],[-.363,.511],[-.391,.511]]);
        number([[-.158,.523],[-.188,.523],[-.221,.393],[-.191,.393]]);
      }
    }
    if(muscle) {
      box(black,0,.487,front-.019,1.696,.246,.05);
      for(let i=-2;i<=2;i++) box(steel,0,.49+.038*i,front-.046,.691,.013,.012);
      box(alloy,0,.321,front-.035,1.818,.055,.112);
      box(alloy,0,.285,back+.025,1.782,.078,.104);
      box(black,0,.523,back+.003,1.766,.29,.043);
      box(steel,0,.657,back+.029,1.729,.017,.023);
      box(trim,0,.281,back+.081,1.707,.023,.013);
      box(black,0,.805,-1.442,.491,.126,.623,-.084);
      box(steel,0,.821,-1.753,.41,.055,.032);
      box(trim,0,.74,2.218,1.705,.055,.133,-.242);
      for(const s of sides){
        stripe(accent,s*.17,.26,front,wind);
        stripe(accent,s*.17,.26,deck,back);
        for(const x of [.489,.726]) light(lamp,s*x,.488,front-.026,.086,.036);
        for(const x of [.391,.546,.701]) {
          box(steel,s*x,.537,back+.033,.134,.188,.027);
          box(tail,s*x,.537,back+.05,.106,.157,.025);
          box(black,s*x,.537,back+.066,.048,.095,.009);
        }
        box(amber,s*.643,.223,front-.034,.158,.061,.041);
        sidePanel(trim,s,[[-1.043,.239],[-1.043,.168],[.923,.168],[.923,.239]]);
        sidePanel(alloy,s,[[-1.043,.26],[-1.043,.242],[.923,.242],[.923,.26]]);
        sidePanel(amber,s,[[-2.273,.312],[-2.122,.312],[-2.122,.351],[-2.273,.351]]);
        sidePanel(tail,s,[[1.946,.353],[2.107,.353],[2.107,.391],[1.946,.391]]);
        for(let i=0;i<3;i++) sidePanel(trim,s,[[.612+i*.085,.455],[.639+i*.085,.455],[.727+i*.085,.648],[.697+i*.085,.648]]);
      }
    }
    if(turbo) {
      wing(1.002,1.778,.975,.282,.541);
      box(black,0,.484,back+.008,1.738,.289,.047);
      for (const y of [.405,.452,.499,.546]) box(trim,0,y,back+.033,.734,.017,.011);
      for(let i=0;i<8;i++) {
        const z=1.167+.103*i;
        box(trim,0,section(z).h+.033,z,.953,.042,.083,-.232);
      }
      for(const s of sides) {
        headlight(s,-2.132,-1.845);
        box(trim,s*.711,.211,front-.005,.316,.076,.041);
        box(amber,s*.916,.269,-2.168,.068,.053,.078);
        for(const x of [.491,.728]) light(tail,s*x,.508,back+.026,.079,.02);
        sidePanel(trim,s,[[-.124,.225],[.557,.286],[.926,.608],[.594,.608]],.015);
        sidePanel(black,s,[[.525,.311],[.796,.413],[.918,.607],[.658,.592]],.03);
        for(let i=0;i<3;i++) sidePanel(paint,s,[[.518+i*.063,.341+i*.073],[.87,.341+i*.073],[.87,.363+i*.073],[.518+i*.063,.363+i*.073]],.034);
        for(let i=0;i<4;i++) box(black,s*(.104+i*.183),.142,back-.178,.033,.128,.409,.11);
      }
    }
    if(open) {
      box(trim,0,.296,front-.01,.828,.214,.049);
      for(let i=-5;i<=5;i++) box(alloy,i*.062,.297,front-.04,.019,.17,.029);
      box(alloy,0,.181,front-.022,1.361,.042,.053);
      box(alloy,0,.239,back+.017,1.461,.053,.071);
      box(trim,0,.353,back+.011,.388,.14,.037);
      box(steel,0,.237,back+.057,1.399,.015,.013);
      box(alloy,0,.511,back+.01,.192,.017,.023);
      for(const s of sides){
        light(lamp,s*.567,.496,-1.777,.105,.117);
        light(amber,s*.58,.284,-1.907,.036,.014);
        light(tail,s*.526,.416,back-.023,.076,.042);
        light(amber,s*.349,.411,back-.009,.039,.022);
        stripe(alloy,s*.195,.018,front+.049,wind);
        for(let i=0;i<3;i++) box(steel,s*.828,.431,-.761+i*.061,.024,.126,.022,.241);
      }
    }
    if(proto) {
      stripe(accent,0,.321,front,wind);
      stripe(accent,0,.222,deck,back);
      wing(.968,2.115,.984,.328,.473);
      for(const s of sides){
        const x=.021*s;
        face(accent,[x,.969,.387],[x,.887,1.499],[x,.555,2.087],[x,.54,.39]);
        headlight(s,-2.121,-1.826);
        for(let i=0;i<5;i++) box(trim,s*.844,.758-i*.012,-1.429+i*.063,.211,.024,.046,.026);
        sidePanel(black,s,[[-1.026,.174],[.923,.174],[.928,.487],[.49,.4],[-.876,.313]],.012);
        sidePanel(accent,s,[[-.978,.206],[.842,.206],[.862,.272],[-.921,.262]],.019);
        sidePanel(accent,s,[[.287,.272],[.862,.272],[.939,.42],[.733,.422]],.019);
        box(black,s*.67,.376,back+.002,.472,.204,.031);
        box(tail,s*.669,.439,back+.034,.438,.037,.036);
        for (const x of [.528,.674,.82]) box(tail,s*x,.379,back+.03,.111,.029,.024);
        box(steel,s*.671,.316,back+.025,.401,.016,.018);
        for(let i=0;i<4;i++) box(black,s*(.119+i*.187),.172,back-.27,.029,.215,.58,.092);
      }
    }
    return section;
  }

  function classicBody({compact,front,back,belt,width,hubY,axles,sides}, palette, tools) {
    const {paint,trim,black,glass,alloy,steel,amber,tail,lamp}=palette;
    const {box,face,surface}=tools;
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
    if (compact) {
      // Vertical clusters, hatch handle and high stop lamp below the roof lip.
      box(trim,0,.653,back+.006,.314,.048,.029);
      box(steel,0,.665,back+.024,.251,.012,.013);
      box(trim,0,1.317,1.396,.536,.052,.044);
      box(tail,0,1.318,1.423,.462,.029,.014);
      box(black,0,.833,1.539,1.639,.026,.032);
    } else {
      box(steel,0,.561,back+.035,1.561,.012,.024);
      box(tail,0,.886,1.997,.39,.025,.048);
      for(let i=-2;i<=2;i++) box(black,i*.177,.163,back+.011,.024,.102,.127,-.11);
    }
    for (const s of sides) {
      const x=compact?.595:.582;
      box(black,s*x,lightY,front-.012,.385,compact?.197:.095,.055);
      box(lamp,s*x,lightY,front-.043,.327,compact?.15:.062,.01);
      box(amber,s*.736,lightY,front-.051,.064,compact?.15:.065,.018);
      if(compact) {
        box(trim,s*.538,.46,back+.031,.486,.19,.037);
        box(tail,s*.536,.501,back+.055,.447,.072,.026);
        box(tail,s*.658,.414,back+.054,.202,.058,.024);
        box(amber,s*.489,.414,back+.054,.102,.058,.024);
        box(alloy,s*.367,.414,back+.054,.104,.058,.024);
      } else {
        box(trim,s*.535,.458,back+.038,.493,.16,.03);
        for(const y of [.423,.489]) box(tail,s*.488,y,back+.059,.359,.043,.023);
        box(tail,s*.661,.456,back+.059,.038,.108,.023);
        box(amber,s*.731,.456,back+.058,.065,.108,.022);
        box(alloy,s*.341,.456,back+.058,.059,.038,.022);
      }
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
    return section;
  }

  function buildCar(car, environment) {
    environment ??= trackReflections(root.THREE);
    if (car.id === 'formula') return formulaCar(car, environment);
    const T = root.THREE;
    const shape = bodies[car.id];
    const compact = car.id === 'sprint';
    const scale = root.StuntsPhysics.SCALE;
    const model = new T.Group();
    const body = new T.Group();
    const radius = shape?.radius ?? (compact ? .32 : .31);
    const hubY = shape ? radius-.045 : compact ? .275 : .265;
    const hubX = shape?.hubX ?? (compact ? .86 : .84);
    const axles = shape?.axles ?? (compact ? [-1.02, 1.04] : [-1.27, 1.25]);
    const front = shape?.stations[0][0] ?? (compact ? -1.68 : -2.16);
    const back = shape?.stations.at(-1)[0] ?? (compact ? 1.61 : 2.1);
    const width = compact ? .92 : .959;
    const belt = shape?.belt ?? (compact ? .81 : .697);
    const base = car.livery || shape?.paint || (compact ? '#00988f' : '#e31409');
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
    const paint = finish(base, 84, .104);
    // Preserve highlight headroom on white, yellow and saturated paint.
    paint.color.multiplyScalar(.8);
    const trim = finish(0x161b22, 30);
    const black = finish(0x090c13, 8);
    const tire = finish(0x181a1d, 6);
    const glass = finish(0x203646, 56, .25);
    glass.specular.setHex(0x0b0b0b);
    const alloy = finish(0xc8ccd0, 76, .18);
    const steel = finish(0x565960, 48, .1);
    const amber = finish(0xff8411, 54);
    const tail = finish(0xa6101d, 62);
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
    const racing=!!car.livery;
    const tools={box,face,surface,racing};
    const palette={paint,trim,black,glass,alloy,steel,amber,tail,lamp};
    const roof=shape?.roof ?? (compact ? 1.342 : 1.138);
    if(shape) palette.accent=racing && ['rally','prototype'].includes(car.id)
      ? trim : finish(shape.accent,54,.034);
    const section=shape ? coachwork(car.id,shape,palette,tools)
      : classicBody({compact,front,back,belt,width,hubY,axles,sides},palette,tools);
    if(racing) raceNumbers(car,face,section,paint,black,lamp);
    else rearBadge(car.id,tools,palette);
    box(black,0,.19,0,1.51,.13,back-front-.11);
    // Shallow underside relief, batched into the existing finishes. These
    // parts stay inside the sills and above the bottom of the splitter.
    function strip(material,x,z,u,v,y,w) {
      const k=w/(2*Math.hypot(u-x,v-z)), dx=(z-v)*k, dz=(u-x)*k;
      face(material,[x+dx,y,z+dz],[x-dx,y,z-dz],[u-dx,y,v-dz],[u+dx,y,v+dz]);
    }
    const floorLength=axles[1]-axles[0]-.68;
    for (const z of axles) {
      box(trim,0,.115,z,1.44,.034,.192);
      box(steel,0,.099,z,1.36,.018,.05);
      box(trim,0,.101,z,.36,.038,.49);
      for (const dz of [-.12,0,.12]) box(steel,0,.085,z+dz,.26,.009,.032);
    }
    for (const s of sides) {
      box(trim,s*.425,.117,0,.56,.022,floorLength);
      for (let i=0;i<4;i++) box(black,s*(.236+i*.115),.106,0,.058,.014,floorLength-.12);
      box(steel,s*.671,.108,0,.033,.014,floorLength+.18);
      for (const z of axles) for (const offset of [-.29,.29]) {
        strip(steel,s*.27,z+offset,s*.72,z,.095,.073);
        box(alloy,s*.27,.092,z+offset,.061,.01,.061);
      }
      // Twin pipes diverge into strapped silencers and meet the tailpipes.
      const inlet=back-.6, outlet=back-.13;
      const path=[[.065,(compact||['rally','muscle','roadster'].includes(car.id))?axles[0]+.22:.25],[.065,inlet-.45],[.426,inlet],[.426,outlet],[.554,back-.08],[.554,back]];
      for (let i=1;i<path.length;i++) {
        const [x,z]=path[i-1], [u,v]=path[i];
        strip(steel,s*x,z,s*u,v,.089,.079);
        strip(alloy,s*x,z,s*u,v,.087,.028);
      }
      box(steel,s*.426,.101,back-.361,.263,.037,.427);
      for (const dz of [-.129,.129]) box(trim,s*.426,.086,back-.361+dz,.271,.012,.046);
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
    const rim=shape?.rim ?? .206;
    const spokeFinish=car.id==='rally'?finish(0xd4a23a,72,.084):
      car.id==='prototype'||car.id==='turbo'?steel:alloy;
    cylinder(rim+.016,.019,steel,.108);
    cylinder(rim-.005,.021,black,.112);
    ring(rim,.012,car.id==='prototype'?trim:spokeFinish,.122);
    cylinder(.152,.016,steel,.119);
    const spokes=shape?.spokes ?? (compact?8:5);
    for(let i=0;i<spokes;i++) {
      const a=i*2*Math.PI/spokes;
      const spoke=part(new T.BoxGeometry(.035,rim-.023,shape?.spokes ? .24/spokes : compact?.027:.048),spokeFinish);
      spoke.rotation.x=a+(car.id==='turbo'?.34:.14);
      const d=(rim+.016)/2;
      spoke.position.set(.138,d*Math.cos(a),d*Math.sin(a));
    }
    cylinder(.063,.036,spokeFinish,.144);
    cylinder(.038,.039,car.id==='prototype'?palette.accent:trim,.148);
    batchParts(wheelParts);
    model.wheels=[];
    for(const z of axles) for(const side of sides) {
      const pivot = new T.Group();
      pivot.position.set(side*hubX/scale,hubY/scale,z/scale);
      pivot.front=z<0;
      pivot.spin = wheelParts.clone();
      pivot.spin.scale.x=side*(shape?.tread ?? 1);
      pivot.add(pivot.spin);
      model.add(pivot);
      model.wheels.push(pivot);
      pivot.scale.setScalar(1/scale);
    }
    body.scale.setScalar(1/scale);
    model.scale.setScalar(scale);
    model.setBraking = active => tail.emissive.setHex(active ? 0xff421b : 0x1a0103);
    model.setBraking(false);
    return model;
  }
  root.StuntExCarModel = buildCar;
})(window);
