'use strict';

(function (root) {
  const { V, Q } = root;
  const lead = 18, radius = 19, shift = 22, twistLength = 142;
  const rollRadius = 6.5, riseBlend = 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = t => t * t * (3 - 2 * t);
  const rampHeight = d => d < 12 ? .00625*d*d : d < 30 ? .9+.15*(d-12) :
    3.6 * (1-ease(clamp((d-30)/15,0,1)));

  // The editor looks down on the world. Reserve straight approaches on
  // both sides so a rotated or moved element still meets its neighbours.
  function editorSection(points, segment, kind, a, b, height) {
    const length = Math.hypot(b.x-a.x,b.z-a.z);
    const dx = (b.x-a.x)/length, dz = (b.z-a.z)/length;
    const side = kind === 'loop' ? shift/2 : 0;
    const rise = kind === 'roll' ? 13 : 0;
    const width = kind === 'jump' ? 54 : lead*2 + (rise ? twistLength : 0);
    const run = (length-width)/2, count = Math.ceil(run/2.9);
    const road = (along,offset,h) => ({
      x:a.x+dx*along-dz*offset, z:a.z+dz*along+dx*offset, h, segment, curve:false
    });
    for (let k=0;k<count;k++) {
      const t=k/count, f=ease(t);
      points.push(road(run*t,-side*f,rise*f));
    }
    if (kind === 'jump') {
      for (let k=0;k<18;k++) points.push({ ...road(run+k*3,0,rampHeight(k*3)), jump:k+1 });
    } else {
      const start=road(run,-side,rise);
      const section=append(kind,points,start.x,height-start.z,rise,Math.atan2(dx,-dz));
      for (let i=section.startIndex;i<section.endIndex;i++) {
        points[i].z=height-points[i].z;
        points[i].segment=segment;
      }
    }
    for (let k=0;k<count;k++) {
      const t=k/count, f=1-ease(t);
      points.push(road(run+width+run*t,side*f,rise*f));
    }
  }

  // The mesh, tyre contact, gates and replay cameras use the same ribbon, sampled
  // by arc length. Offset the loop exit to keep both roads clear of each other.
  function append(kind, points, x, z, height, heading) {
    const loop = kind === 'loop';
    const startIndex = points.length, frames = [];
    const direction = [Math.sin(heading), 0, -Math.cos(heading)];
    const horizontal = [Math.cos(heading), 0, Math.sin(heading)];
    const span = loop ? 0 : twistLength;
    function frame(along, rise, side, pitch, roll, drift, climb = 0) {
      const centre = V.madd(V.madd([x, height + rise, -z], direction, along), horizontal, side);
      const q = Q.mul(Q.axisAngle([0,1,0], -heading),
        Q.mul(Q.axisAngle([1,0,0],pitch), Q.axisAngle([0,0,-1],roll)));
      const forward = V.norm(V.madd(V.madd(Q.rotate(q,[0,0,-1]), horizontal, drift), [0,1,0], climb));
      const right = V.norm(V.cross(forward, Q.rotate(q,[0,1,0])));
      const up = V.cross(right, forward);
      const prev = frames.at(-1);
      const distance = prev ? prev.distance + V.len(V.sub(centre,prev.centre)) : 0;
      frames.push({ centre, right, forward, up, distance,
        q: Q.fromAxes(right,up,V.scale(forward,-1)) });
    }
    for (let d=0; d<lead; d+=2) frame(d,0,0,0,0,0);
    for (let i=0; i<=120; i++) {
      const t = i/120;
      if (loop) {
        const a = 2*Math.PI*t;
        frame(lead + radius*Math.sin(a), radius*(1-Math.cos(a)), shift*ease(t),
          a,0,6*t*(1-t)*shift/(2*Math.PI*radius));
      } else {
        const a = 2*Math.PI*ease(t);
        // Blend two metres of the rise into a longer sinusoid. This
        // rounds the approach and avoids a sharp crest on the outer lane.
        const b = 2*Math.PI*t, db = 2*Math.PI / span, da = 6*t*(1-t)*db;
        const h = rollRadius * (1-Math.cos(a)) + riseBlend * (Math.cos(a) - Math.cos(b));
        const climb = rollRadius * da * Math.sin(a) + riseBlend * (db * Math.sin(b) - da * Math.sin(a));
        frame(lead+span*t, h, -rollRadius*Math.sin(a), 0, a, -rollRadius*da*Math.cos(a), climb);
      }
    }
    for (let d=2; d<=lead; d+=2) frame(lead+span+d,0,loop?shift:0,0,0,0);
    prepareSurface(frames);
    const last = frames.at(-1);
    const section = { kind, frames, startIndex, endIndex: startIndex+frames.length-1, length: last.distance };
    for (const f of frames.slice(0,-1)) {
      points.push({ x:f.centre[0], z:-f.centre[2], h:f.centre[1], curve:0, bank:0,
        frame:f, section });
    }
    return section;
  }

  function enter(car, sections) {
    for (const section of sections) {
      const start = section.frames[0];
      const delta = V.sub(car.pos,start.centre);
      const distance = V.dot(delta,start.forward);
      if (distance < 0 || distance > 1 || Math.abs(delta[1]) > .8) continue;
      const offset = V.dot(delta,start.right), speed = V.dot(car.vel,start.forward);
      if (Math.abs(offset) > 7.6 || speed <= 0 || V.dot(start.forward,car.local([0,0,-1])) < .7) continue;
      return { section, distance, index: section.startIndex, speed, offset,
        lateral: V.dot(car.vel,start.right), initial: car.q.slice() };
    }
    return null;
  }

  // Differentiate the actual ribbon with respect to centreline arc length.
  // At lateral coordinate u, X(s,u) = centre(s) + u * right(s).
  // Its tangent, surface normal and curvature all change across a twist.
  function prepareSurface(frames) {
    for (let i = 0; i < frames.length; ++i) {
      const f = frames[i], a = frames[i-1], b = frames[i+1];
      f.bend = f.turn = f.twist = [0,0,0];
      if (!a || !b || f.distance < lead || frames.at(-1).distance - f.distance < lead - 1e-6) continue;
      const before = f.distance - a.distance, after = b.distance - f.distance;
      const span = before + after;
      f.bend = V.scale(V.sub(b.forward, a.forward), 1 / span);
      f.turn = V.scale(V.sub(b.right, a.right), 1 / span);
      const left = V.scale(V.sub(f.right, a.right), 1 / before);
      const right = V.scale(V.sub(b.right, f.right), 1 / after);
      f.twist = V.scale(V.sub(right, left), 2 / span);
    }
  }

  function surface(state) {
    const { section, distance, offset } = state;
    const { frames, startIndex } = section;
    let i = state.index - startIndex;
    while (i < frames.length - 2 && frames[i+1].distance < distance) i++;
    while (i > 0 && frames[i].distance > distance) i--;
    state.index = i + startIndex;
    const a = frames[i], b = frames[i+1];
    const t = clamp((distance - a.distance) / (b.distance - a.distance), 0, 1);
    const mix = key => V.lerp(a[key], b[key], t);
    const right = V.norm(mix('right')), turn = mix('turn');
    const ds = V.madd(mix('forward'), turn, offset);
    const scale = V.len(ds), forward = V.scale(ds, 1 / scale);
    const up = V.norm(V.cross(right, forward));
    const rate = state.speed / scale;
    // Curvature acceleration along the current line, including motion
    // across the rotating road. Its normal component sets the tyre load.
    const dss = V.madd(mix('bend'), mix('twist'), offset);
    const curve = V.madd(V.scale(dss, rate * rate), turn, 2 * rate * state.lateral);
    return { centre: mix('centre'), forward, right, up, scale, curve };
  }

  function detach(car) {
    const { section, distance } = car.stunt;
    car.stuntFall = { section, distance, time: 0 };
    car.stunt = null;
    for (const w of car.wheels) {
      w.load = w.comp = w.prevComp = w.slip = 0;
      w.contact = null;
    }
  }

  // A road can push on a tyre but it cannot pull. Project Newton's law on
  // the local normal. On a circular crest this becomes N/m = v²/r - g
  // plus aerodynamic downforce. Never add speed or enforce forward motion.
  function step(car, dt, inp, drive) {
    const state = car.stunt, { section } = state;
    const f = surface(state);
    const v = state.speed, u = state.lateral, speed = Math.hypot(v, u);
    const normal = V.dot(f.curve, f.up) + 9.81 * f.up[1] +
      (car.spec.downforce ?? .6) * speed * speed / car.mass;
    if (normal <= 0) {
      detach(car);
      return;
    }
    const grip = car.tyreGrip * normal;
    const braking = ((inp.brake || 0) * car.brakeForce + (inp.handbrake ? 12000 : 0)) / car.mass;
    const drag = car.drag * speed / car.mass;
    const engine = clamp(drive / car.mass, -.5 * grip, .5 * grip);
    const driveAccel = engine - Math.sign(v) * Math.min(braking, Math.abs(v) / dt) - 24 * v / car.mass;
    const longitudinal = clamp(driveAccel, -grip, grip);
    const sideLimit = Math.sqrt(Math.max(0, grip * grip - longitudinal * longitudinal));
    const sideCurve = V.dot(f.curve, f.right);
    const sideGravity = -9.81 * f.right[1];
    const steering = v * Math.abs(v) * Math.tan(car.steer) / car.wheelbase;
    const slip = (inp.handbrake ? .5 : 1) * 44000 * u / car.mass;
    const lateral = clamp(steering - slip, -sideLimit, sideLimit);
    const tangent = -9.81 * f.forward[1] + longitudinal - drag * v;
    // Transfer between the two tangent components as the local basis turns.
    const turn = Math.abs(v) > 1e-6 ? sideCurve / v : 0;
    state.speed += dt * (tangent + turn * u);
    state.lateral += dt * (sideGravity + lateral - sideCurve - drag * u);
    state.distance += dt * state.speed / f.scale;
    state.offset += dt * state.lateral;
    // The guardrails bound the paved deck. Impacts cost momentum.
    if (Math.abs(state.offset) > 6.72) {
      state.offset = Math.sign(state.offset) * 6.72;
      state.lateral *= -.15;
      state.speed *= 1 - .36 * dt;
    }
    const next = surface(state);
    const load = car.mass * normal / 4;
    const ride = .1 - Math.min(.13, load / car.k);
    car.pos = V.madd(V.madd(next.centre, next.right, state.offset), next.up, ride);
    const q = Q.fromAxes(next.right, next.up, V.scale(next.forward, -1));
    const yaw = -Math.atan2(state.lateral, Math.max(Math.abs(state.speed), 1));
    // A bounce off a rail changes velocity immediately, not chassis angle.
    state.yaw = (state.yaw || 0) + clamp(yaw - (state.yaw || 0), -2 * dt, 2 * dt);
    const last = car.q;
    car.q = Q.slerp(state.initial, Q.mul(q, Q.axisAngle([0,1,0], state.yaw)), clamp(state.distance / 8, 0, 1));
    const dq = Q.mul(car.q, Q.conj(last));
    car.w = V.scale(dq, (dq[3] < 0 ? -2 : 2) / dt);
    car.speed = state.speed;
    car.vel = V.madd(V.scale(next.forward, state.speed), next.right, state.lateral);
    car.airTime = 0;
    car.surface = root.StuntsPhysics.SURF_ROAD;
    for (const wheel of car.wheels) {
      wheel.load = load;
      wheel.comp = wheel.prevComp = Math.min(.13, load / car.k);
      wheel.spinRate = state.speed / car.radius;
      wheel.spin += wheel.spinRate * dt;
      wheel.slip = Math.abs(driveAccel - longitudinal) > .1 ? .2 : 0;
    }
    if (state.distance >= section.length || state.distance <= 0) {
      car.pos = V.madd(car.pos, next.forward, state.distance - clamp(state.distance, 0, section.length));
      car.stunt = null;
    }
  }

  // Track furniture is separate from the contact surface. Each span is one
  // batched mesh, so the steelwork does not add thousands of draw calls.
  function decorate(shapes, place, points, sections) {
    const gold = '#ffb41b', orange = '#f35825', white = '#fff7dd';
    const steel = '#515869', ink = '#182131', scarlet = '#a53622';
    const zinc = '#b7c8cd', aqua = '#51efe7', teal = '#157e96';
    const scale = 1/root.StuntsPhysics.SCALE;
    let shape, origin;
    function model(name, position) {
      shape = shapes[name] = { verts: [], prims: [] };
      origin = position;
      place.push({ shape:name, x:origin[0]*scale, y:0, z:-origin[2]*scale, kind:'fence', paint:0, rot:0 });
    }
    function vertex([x,y,z]) {
      return shape.verts.push([(x-origin[0])*scale,y*scale,(origin[2]-z)*scale])-1;
    }
    function face(idx,color) {
      shape.prims.push({ type:idx.length, idx, materials:[color] });
    }
    function quad(a,b,c,d,color) {
      face([vertex(a),vertex(b),vertex(c),vertex(d)],color);
    }
    function beam(a,b,w,color,closed=true) {
      const dir = V.norm(V.sub(b,a));
      const u = V.scale(V.norm(V.cross(dir,Math.abs(dir[1])>.98 ? [1,0,0] : [0,1,0])),w/2);
      const v = V.cross(dir,u);
      const rim = p => [V.add(p,u),V.add(p,v),V.sub(p,u),V.sub(p,v)].map(vertex);
      const l = rim(a), r = rim(b);
      for (let k=0;k<4;k++) face([l[k],r[k],r[(k+1)%4],l[(k+1)%4]],color);
      if (closed) { face(l,color); face(r,color); }
    }
    const at = (f,x,y,z=0) => V.madd(V.madd(V.madd(f.centre,f.right,x),f.up,y),f.forward,z);
    const foot = p => [p[0],-.12,p[2]];
    function arrows(f,tone) {
      for (const s of [-1,1]) {
        quad(at(f,0,.043,1.8),at(f,s*3.7,.043,.1),at(f,s*3.7,.043,-1.2),at(f,0,.043,.5),tone);
      }
    }
    // The signs use shapes so that they work on the mirrored side and
    // custom courses, with no fonts, image loads or extra materials.
    function entrance(f,kind,accent) {
      for (const s of [-1,1]) {
        const x=s*9.65, pin=at(f,x,0);
        const panel=(u,h,z=0)=>at(f,x+u,h,z);
        const rect=(l,r,b,t,z,c)=>quad(panel(l,b,z),panel(r,b,z),panel(r,t,z),panel(l,t,z),c);
        const stem=foot(pin);
        beam(stem,panel(0,5),.72,steel);
        beam(stem,V.madd(stem,[0,1,0],.72),2.1,ink);
        if (f.centre[1]>2) beam(panel(0,-2.5),at(f,s*7.7,-.6),.54,zinc);
        rect(-.78,.78,.28,3.8,-.4,ink);
        for(const y of [.46,1.35,2.24]) for(const i of [-1,1]) {
          quad(panel(0,y+.42,-.45),panel(i*.68,y,-.45),panel(i*.68,y+.44,-.45),panel(0,y+.86,-.45),accent);
        }
        // A deep, clipped-corner housing around each pictogram.
        const rim=[[-1.42,3.61],[-1.04,3.23],[1.04,3.23],[1.42,3.61],
          [1.42,5.67],[1.04,6.05],[-1.04,6.05],[-1.42,5.67]];
        const edge=(z,t)=>rim.map(([u,h])=>vertex(panel(u*t,4.64+(h-4.64)*t,z)));
        const back=edge(.22,1), front=edge(-.47,1);
        face(back,steel); face(front,accent); face(edge(-.55,.91),ink);
        for (let i=0;i<8;i++) {
          const j=(i+1)%8;
          face([front[i],front[j],back[j],back[i]],steel);
        }
        const icon=(u,v)=>panel(u,4.64+v,-.62);
        if (kind==='jump') {
          quad(icon(-1,-.72),icon(-.14,-.72),icon(-.14,.28),icon(-1,-.22),white);
          for(let i=0;i<4;i++) {
            const x=.04+i*.28, y=.43+.19*i-.095*i*i;
            quad(icon(x,y),icon(x+.17,y),icon(x+.17,y+.2),icon(x,y+.2),accent);
          }
        } else {
          const roll=kind==='roll';
          const ring=(i,r)=>panel((roll ? -1 : 1)*r*Math.cos(i*Math.PI/8),4.64+r*Math.sin(i*Math.PI/8),-.59);
          for (let k=roll ? -2 : -4;k<12;k++) {
            quad(ring(k,.62),ring(k,.87),ring(k+1,.87),ring(k+1,.62),white);
          }
          if (roll) face([icon(-.15,-.74),icon(.41,-.32),icon(.41,-1.11)].map(vertex),accent);
          else quad(icon(-1,-.93),icon(1,-.93),icon(1,-.66),icon(-1,-.66),accent);
        }
      }
    }
    // Two-part stencils follow the actual bank and pitch between samples.
    // Keep the middle of the road clear of paint while the car is inverted.
    function guides(a,b,s,color) {
      const point=(x,t)=>V.lerp(at(a,s*x,.045),at(b,s*x,.045),t);
      for (const x of [4.5,6.45])
        quad(point(x,0),point(5.5,.57),point(5.5,.96),point(x,.39),color);
    }

    function gusset(f,s,h) {
      const plate=(x,y,z)=>vertex(at(f,s*x,h+y,z));
      const rim=x=>[plate(x,-.2,-.25),plate(x,-.2,.25),plate(x,.2,.25),plate(x,.2,-.25)];
      const a=rim(7.79), b=rim(8.08);
      for (let k=0;k<4;k++) {
        const j=(k+1)%4;
        face([a[k],a[j],b[j],b[k]],steel);
      }
      face(b,ink);
      face(Array.from({length:6},(_,k)=>plate(8.11,.12*Math.sin(k*Math.PI/3),.12*Math.cos(k*Math.PI/3))),zinc);
    }

    function deck(frames,loop,accent,paint) {
      for (let i=0;i<frames.length-1;i++) {
        const a=frames[i], b=frames[i+1];
        quad(at(a,-8,-.56),at(a,8,-.56),at(b,8,-.56),at(b,-8,-.56),ink);
        if (i%4===0) beam(at(a,-7.85,-.68),at(a,7.85,-.68),.52,steel,false);
        for (const s of [-1,1]) {
          const strip=(x,y,u,v,c)=>quad(at(a,s*x,y),at(b,s*x,y),at(b,s*u,v),at(a,s*u,v),c);
          strip(7.86,.19,7.86,.57,ink);
          strip(7.86,.57,7.86,.78,i%6===0 ? white : accent);
          strip(7.86,.78,8.07,.78,zinc);
          strip(8.04,-.42,8.04,-.04,paint);
          if (i%3===0) beam(at(a,s*7.99,-.5),at(a,s*7.99,.88),.24,steel);
          if (i>=9 && i<frames.length-10 && (i-9)%12<2)
            guides(a,b,s,(i-9)%12 ? accent : white);
          // Open Warren trusses and twin bottom flanges around the arc.
          if (i%2===0) {
            const c=frames[i+2];
            const bar=(h,k,w,color)=>beam(at(a,s*7.8,h),at(c,s*7.8,k),w,color,false);
            bar(-1.83,-1.83,.38,paint);
            if (loop && i>=10 && i<=128) gusset(a,s,i%4===0 ? -.65 : -1.83);
            if (i%4===0) bar(-.65,-1.83,.29,accent);
            else bar(-1.83,-.65,.29,accent);
          }
        }
      }
    }

    function loopTowers(frames) {
      const start=frames[0];
      for (const index of [29,39,49,89,99,109]) {
        const f=frames[index], side=index<69 ? -1 : 1;
        const top=at(f,side*7.8,-1.8);
        const reach=radius+2+(30-Math.abs(69-index))*.43;
        const base=foot(at(start,shift/2+side*22.2,0,lead-side*reach));
        const brace=V.madd(V.madd(base,start.right,side*3.5),start.forward,side*5);
        for (const p of [base,brace]) {
          beam(p,V.madd(p,[0,1,0],1.35),2.46,steel);
          beam(V.madd(p,[0,1,0],1.35),V.madd(p,[0,1,0],1.58),2.18,gold);
        }
        beam(top,base,1.04,orange);
        beam(at(f,-side*7.8,-1.8),top,.62,scarlet);
        const join=V.lerp(base,top,.82);
        beam(brace,join,.78,scarlet);
        // Keep all cross braces on the actual two sloping legs.
        for(let i=0;i<4;i++) {
          const from=i%2 ? base : brace, to=i%2 ? brace : base;
          beam(V.lerp(from,join,.15+i*.18),V.lerp(to,join,.33+i*.18),.34,gold,false);
        }
      }
    }

    function rollCage(frames) {
      const start=frames[0], step=Math.PI/12;
      let prev;
      for (const i of [9,29,49,69,89,109,129]) {
        const f=frames[i], along=V.dot(V.sub(f.centre,start.centre),start.forward);
        const hub=at(start,0,rollRadius,along);
        const pt=(k,r=13,z=0)=>at(start,r*Math.cos(k*step),rollRadius+r*Math.sin(k*step),along+z);
        // Box-section collars with a recessed inner sill and indexed lamps.
        const rim=(r,z)=>Array.from({length:24},(_,k)=>vertex(pt(k,r,z)));
        const inner=rim(12.4,-.64), rimLight=rim(12.67,-.64), outer=rim(13.78,-.64);
        const inside=rim(12.4,.64), outside=rim(13.78,.64);
        for(let k=0;k<24;k++) {
          const j=(k+1)%24;
          const band=(l,r,c)=>face([l[k],r[k],r[j],l[j]],c);
          band(inner,rimLight,k%3 ? aqua : white);
          band(rimLight,outer,k%6 ? ink : teal);
          band(inner,inside,k%3 ? steel : aqua);
          band(inside,outside,teal);
          band(outside,outer,steel);
          if (k%3===0) {
            // Stagger the lights so they spiral clockwise through the rings.
            const mark=k-(i-9)/20;
            quad(pt(mark,12.84,-.7),pt(mark+.7,12.84,-.7),
              pt(mark+.92,13.6,-.7),pt(mark+.22,13.6,-.7),aqua);
          }
        }
        for(const k of [14,22]) {
          const p=pt(k), base=foot(p);
          beam(p,base,1.34,steel);
          beam(base,V.madd(base,[0,1,0],1.4),2.9,teal);
          beam(V.lerp(base,p,.46),pt(k===14 ? 12 : 24),.58,teal);
        }
        // Each bearing connects the rotating underside to the fixed ring,
        // including the longitudinal displacement of the banked deck.
        for (const s of [-1,1]) {
          const joint=at(f,s*7.8,-1.8), delta=V.sub(joint,hub);
          const k=Math.atan2(delta[1],V.dot(delta,start.right))/step;
          beam(joint,pt(k),.61,zinc);
          beam(joint,pt(k+s*1.35),.47,teal);
        }
        if (prev) for (const k of [0,5,7,12,16,20]) beam(prev(k),pt(k),.42,steel,false);
        prev=pt;
      }
    }

    for (const {frames,kind,startIndex} of sections) {
      const loop=kind==='loop', accent=loop ? gold : aqua;
      model('steel-'+startIndex,frames[0].centre);
      entrance(frames[0],kind,accent);
      deck(frames,loop,accent,loop ? orange : teal);
      for (const d of [1,3,5,7]) arrows(frames[d],d%4===1 ? accent : white);
      if (loop) loopTowers(frames);
      else rollCage(frames);
    }
    const roadFrame = p => ({ centre:[p.x,p.h,-p.z],right:[p.dz,0,p.dx],up:[0,1,0],forward:[p.dx,0,-p.dz] });

    function jumpFlag(lip,s) {
      const post=h=>at(lip,s*8.46,h);
      beam(foot(post(0)),post(.02),.7,steel);
      for (let k=0;k<6;k++) beam(post(k*.85),post((k+1)*.85),.35,k%2 ? white : orange,false);
      beam(post(5.1),post(5.49),.57,ink);
      beam(post(5.49),post(5.85),.42,gold);
      // Angled outwards to keep both the takeoff and landing in view.
      const flag=(k,row)=>at(lip,s*(8.46+k*.51),5.08-row*.51-.08*k,.18*k+.23*Math.sin(k*1.6));
      for (let k=0;k<6;k++) for (let j=0;j<4;j++)
        quad(flag(k,j),flag(k+1,j),flag(k+1,j+1),flag(k,j+1),j===3 ? orange : (j+k)%2 ? white : ink);
    }

    function distanceBoard(f,s,d) {
      const p=(u,h,z=0)=>at(f,s*9.78+u,h,d+z);
      const rect=(l,r,b,t,z,c)=>quad(p(l,b,z),p(r,b,z),p(r,t,z),p(l,t,z),c);
      for(const x of [-.79,.79]) beam(p(x,-.12),p(x,.57),.22,steel);
      rect(-1.32,1.32,.48,2.52,0,ink);
      rect(-1.32,1.32,2.52,2.75,0,gold);
      const numerals={0:'abcdef',2:'abdeg',4:'bcfg',6:'acdefg'};
      for(const [i,digit] of [...String(d)].entries()) {
        const x=i*1.12-.56, segments=numerals[digit];
        for(const [key,y] of [['a',2.08],['g',1.42],['d',.76]]) {
          if (segments.includes(key)) rect(x-.4,x+.4,y,y+.16,-.055,white);
        }
        for(const [key,u,y] of [['b',.24,1.58],['c',.24,.92],['e',-.4,.92],['f',-.4,1.58]]) {
          if (segments.includes(key)) rect(x+u,x+u+.16,y,y+.5,-.055,white);
        }
      }
    }

    function jump(start) {
      const ramp=points.slice(start,start+16).map(roadFrame);
      const lip=ramp[10];
      entrance(ramp[0],'jump',gold);
      for (const d of [3,5,7]) arrows(roadFrame(points[start-d]),gold);
      for (let k=0;k<15;k++) {
        const a=ramp[k], b=ramp[k+1];
        for (const s of [-1,1]) {
          const x=s*7.96;
          if (k<10) {
            quad(at(a,x,.05),at(b,x,.05),at(b,x,.56),at(a,x,.56),k%2 ? ink : gold);
            beam(at(a,x,.56),at(b,x,.56),.19,zinc,false);
            if (k%3) guides(a,b,s,k%3===1 ? orange : gold);
          }
          beam(at(a,x,.02),at(b,x,.02),.27,steel,false);
          if (k>=3 && k<=13) {
            const leg=at(a,x,0), next=at(b,x,0);
            beam(leg,foot(leg),.47,steel);
            beam(at(a,s*8.08,-.24),foot(at(b,s*8.08,0)),.36,orange,false);
            beam(foot(leg),foot(next),.3,scarlet,false);
          }
        }
        if (k>=4 && k<=13) {
          quad(at(a,-8,-.52),at(a,8,-.52),at(b,8,-.52),at(b,-8,-.52),ink);
          beam(at(a,-7.96,-.64),at(a,7.96,-.64),.33,steel,false);
        }
      }
      for (const s of [-1,1]) {
        jumpFlag(lip,s);
        // Paint a runway threshold immediately before the break of slope.
        for (let k=0;k<6;k++) {
          const x=s*(.76+k*1.04);
          quad(at(lip,x,.035),at(lip,x+s*.54,.035),
            at(lip,x+s*.54,-.22,-1.7),at(lip,x,-.22,-1.7),white);
        }
      }
      // Mark actual distances from the lip, only along a straight run-out.
      // A custom course can turn immediately after its landing zone.
      let end=15;
      for (let i=start+16;i<points.length && end<64;i++) {
        const p=points[i];
        if (p.curve || p.frame || p.h>.01) break;
        end=V.dot(V.sub([p.x,p.h,-p.z],lip.centre),lip.forward);
      }
      const flat={...lip,centre:[lip.centre[0],0,lip.centre[2]]};
      for (let d=20;d<=60 && d+2<end;d+=5) for (const s of [-1,1]) {
        const major=d%20===0;
        const x=s*(major ? 4.12 : 5.79);
        quad(at(flat,x,.035,d),at(flat,s*6.79,.035,d),
          at(flat,s*6.79,.035,d+.38),at(flat,x,.035,d+.38),major ? gold : white);
        if (major) distanceBoard(flat,s,d);
        else {
          const point=h=>at(flat,s*8.37,h,d);
          beam(point(-.12),point(.58),.29,ink);
          beam(point(.58),point(.87),.32,gold);
        }
      }
    }

    model('ski-jumps',roadFrame(points[0]).centre);
    for(let i=0;i<points.length;i++) {
      const p=points[i], f=roadFrame(p);
      if (p.frame || p.curve) continue;
      if (p.jump===1) jump(i);
      if (!p.jump && p.h>1.3 && i%4===0) {
        for(const s of [-1,1]) {
          beam(at(f,s*5.7,-.43),foot(at(f,s*5.7,0)),.87,steel);
          beam(at(f,s*5.7,-.61),foot(at(f,-s*5.7,0)),.38,orange);
        }
        beam(at(f,-7.9,-.80),at(f,7.9,-.80),1.2,scarlet);
      }
    }
  }

  function jumps(points) {
    return points.filter(p => p.jump === 1).map(p => ({
      start: [p.x, p.h, -p.z], forward: [p.dx, 0, -p.dz]
    }));
  }

  function checkpoints(points, halfWidth) {
    const gates = [];
    // Keep recovery on the approach. Restarting at the foot of a loop
    // would leave a stationary car no room to build up speed.
    const runUp = new Set();
    points.forEach((p, i) => {
      if (p.section?.startIndex !== i) return;
      let distance = 0;
      for (let j = i - 1; j >= 0 && !points[j].frame && distance < 115; --j) {
        distance += Math.hypot(points[j].x - points[j+1].x, points[j].z - points[j+1].z);
        if (distance < 115) runUp.add(j);
      }
    });
    for (let i = 12; i < points.length - 6; i += 12) {
      const p = points[i];
      const gate = { x: p.x, y: p.h, z: -p.z, dx: p.dx, dz: -p.dz, halfWidth: halfWidth + 2 };
      if (!p.frame) gates.push({ ...gate, runUp: runUp.has(i) });
      else if (p.frame.distance > 3 && p.frame.distance < p.section.length - 3) {
        gates.push({ ...gate, section: p.section, distance: p.frame.distance });
      }
    }
    return gates;
  }

  root.StuntExStunts = { append, enter, step, decorate, editorSection, rampHeight, jumps, checkpoints };
})(globalThis);
