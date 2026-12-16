'use strict';

(function (root) {
  const { V, Q } = root;
  const lead = 18, radius = 19, shift = 22, twistLength = 142;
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

  // The mesh, guidance, gates and replay cameras use the same ribbon, sampled
  // by arc length. Offset the loop exit to keep both roads clear of each other.
  function append(kind, points, x, z, height, heading) {
    const loop = kind === 'loop';
    const startIndex = points.length, frames = [];
    const direction = [Math.sin(heading), 0, -Math.cos(heading)];
    const horizontal = [Math.cos(heading), 0, Math.sin(heading)];
    const span = loop ? 0 : twistLength;
    function frame(along, rise, side, pitch, roll, drift) {
      const centre = V.madd(V.madd([x, height + rise, -z], direction, along), horizontal, side);
      const q = Q.mul(Q.axisAngle([0,1,0], -heading),
        Q.mul(Q.axisAngle([1,0,0],pitch), Q.axisAngle([0,0,-1],roll)));
      const up = Q.rotate(q,[0,1,0]);
      const forward = V.norm(V.madd(Q.rotate(q,[0,0,-1]), horizontal, drift));
      const right = V.norm(V.cross(forward,up));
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
        // The middle of the deck winds around an axis three metres overhead.
        frame(lead+span*t,3*(1-Math.cos(a)),-3*Math.sin(a),0,a,0);
      }
    }
    for (let d=2; d<=lead; d+=2) frame(lead+span+d,0,loop?shift:0,0,0,0);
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

  // Inside a stunt guide the chassis along the local deck normal. Keep actual
  // tyre drive, drag, gravity, steering and impact velocities in the tangent plane.
  function step(car, dt, inp, drive) {
    const state = car.stunt, { section } = state;
    const { frames, length, startIndex } = section;
    let i = state.index-startIndex;
    const throttle = car.gear > 0 ? Math.max(0,drive) / car.mass : 0;
    const braking = (inp.brake || inp.handbrake ? Math.max(inp.brake || 0,inp.handbrake ? .65 : 0) : 0);
    const loss = car.drag*state.speed**2/car.mass + .18 + braking*car.brakeForce/car.mass;
    const slope = frames[i].forward[1];
    // Powered entry strips let even the slow starter car crest the loop.
    // Once committed, a low-speed tow keeps a stopped car off the roof.
    const entry = state.distance < lead && !braking && inp.throttle > 0;
    const boost = entry && state.speed < (section.kind === 'loop' ? 30 : 21) ? 11 : 0;
    const accel = Math.min(12,throttle)+boost-loss-9.81*slope;
    state.speed = clamp(state.speed+dt*accel, 8, 77);
    state.distance += dt*state.speed;
    const steering = clamp(inp.steer || 0,-1,1);
    state.lateral += (steering*15 - 3.6*state.lateral)*dt;
    state.offset += dt*state.lateral;
    if (Math.abs(state.offset) > 6.72) {
      state.offset = Math.sign(state.offset)*6.72;
      state.lateral = -state.lateral*.15;
      state.speed *= 1-.36*dt;
    }
    while (i < frames.length-2 && frames[i+1].distance < state.distance) i++;
    while (i > 0 && frames[i].distance > state.distance) i--;
    state.index = i+startIndex;
    const a=frames[i], b=frames[i+1];
    const t = clamp((state.distance-a.distance)/(b.distance-a.distance),0,1);
    const q = Q.slerp(a.q,b.q,t);
    const right = Q.rotate(q,[1,0,0]), up = Q.rotate(q,[0,1,0]);
    const forward = Q.rotate(q,[0,0,-1]);
    const ride = .1 - car.mass*9.81/(4*car.k);
    const centre = V.lerp(a.centre,b.centre,t);
    car.pos = V.madd(V.madd(centre,right,state.offset),up,ride);
    const relativeYaw = -Math.atan2(state.lateral,state.speed);
    car.q = Q.slerp(state.initial, Q.mul(q,Q.axisAngle([0,1,0],relativeYaw)), clamp(state.distance/8,0,1));
    car.speed = state.speed;
    car.vel = V.madd(V.scale(forward,state.speed),right,state.lateral);
    car.w = [0,0,0];
    car.airTime = 0;
    car.surface = root.StuntsPhysics.SURF_ROAD;
    for (const wheel of car.wheels) {
      wheel.load = car.mass*9.81/4;
      wheel.comp = wheel.prevComp = wheel.load/car.k;
      wheel.spinRate = state.speed/car.radius;
      wheel.spin += wheel.spinRate*dt;
      wheel.slip = 0;
    }
    if (state.distance >= length) {
      car.pos = V.madd(car.pos,forward,state.distance-length);
      car.stunt = null;
    }
  }

  // Track furniture is separate from the contact surface. Each span is one
  // batched mesh, so the steelwork does not add thousands of draw calls.
  function decorate(shapes, place, points, sections) {
    const gold = '#ffae1c', orange = '#df4d24', white = '#fff2bb';
    const steel = '#424b5a', ink = '#242738', scarlet = '#a53622';
    const scale = 1/root.StuntsPhysics.SCALE;
    let shape, origin;
    function model(name, position) {
      shape = shapes[name] = { verts: [], prims: [] };
      origin = position;
      place.push({ shape:name, x:origin[0]*scale, y:0, z:-origin[2]*scale, kind:'fence', paint:0, rot:0 });
    }
    function quad(a,b,c,d,color) {
      const idx = [a,b,c,d].map(([x,y,z]) => shape.verts.push([(x-origin[0])*scale,y*scale,(origin[2]-z)*scale])-1);
      shape.prims.push({ type:4, idx, materials:[color] });
    }
    function beam(a,b,w,color) {
      const dir = V.norm(V.sub(b,a));
      const u = V.scale(V.norm(V.cross(dir,Math.abs(dir[1])>.98 ? [1,0,0] : [0,1,0])),w/2);
      const v = V.cross(dir,u);
      const rim = p => [V.add(p,u),V.add(p,v),V.sub(p,u),V.sub(p,v)];
      const l = rim(a), r = rim(b);
      for (let k=0;k<4;k++) quad(l[k],r[k],r[(k+1)%4],l[(k+1)%4],color);
      quad(...l,color);
      quad(...r,color);
    }
    const at = (f,x,y,z=0) => V.madd(V.madd(V.madd(f.centre,f.right,x),f.up,y),f.forward,z);
    const foot = p => [p[0],.02,p[2]];
    function arrows(f,tone) {
      for (const s of [-1,1]) {
        quad(at(f,0,.043,1.8),at(f,s*3.7,.043,.1),at(f,s*3.7,.043,-1.2),at(f,0,.043,.5),tone);
      }
    }
    for (const section of sections) {
      const {frames,kind} = section;
      const loop = kind === 'loop';
      model('steel-'+section.startIndex,frames[0].centre);
      for (let i=0;i<frames.length-1;i++) {
        const a=frames[i], b=frames[i+1];
        const tone = i%8<4 ? gold : white;
        for (const s of [-1,1]) {
          const wall = (x,h1,h2,c) => quad(at(a,x,h1),at(b,x,h1),at(b,x,h2),at(a,x,h2),c);
          wall(s*7.9,.26,.62,ink);
          wall(s*7.91,.62,.75,tone);
          wall(s*7.98,-.19,-.01,orange);
          if (i%2===0) beam(at(a,s*7.94,-.5),at(a,s*7.94,.83),.17,steel);
          // Cross-braced girders are visible from below, including in the mirror.
          wall(s*7.46,-1.2,-.55,scarlet);
          if (i%3===0) {
            const c=frames[Math.min(i+3,frames.length-1)];
            beam(at(a,s*7.52,-.65),at(c,s*7.52,-1.2),.2,gold);
            beam(at(a,-7.55,-.52),at(a,7.55,-.52),.4,steel);
          }
        }
        quad(at(a,-8,-.4),at(a,8,-.4),at(b,8,-.4),at(b,-8,-.4),steel);
      }
      for (const d of [1,3,5,7]) arrows(frames[d],d%4===1 ? gold : white);
      if (loop) {
        for (const index of [29,39,49,89,99,109]) {
          const f=frames[index], side=index<69 ? -1 : 1;
          const top=at(f,side*7.68,-.65);
          const base=foot(at(frames[0],shift/2+side*22.2,0,
            V.dot(V.sub(top,frames[0].centre),frames[0].forward)));
          beam(top,base,.86,orange);
          beam(base,[base[0],1.3,base[2]],2.16,steel);
          const brace=V.madd(V.madd(base,frames[0].right,side*3.5),frames[0].forward,side*5);
          beam(V.lerp(base,top,.8),brace,.52,scarlet);
          beam(V.lerp(base,top,.52),V.lerp(brace,top,.22),.28,gold);
        }
      } else {
        // A series of hoops outlines the twisting ribbon against the sky.
        for (const i of [9,29,49,69,89,109,129]) {
          const along = V.dot(V.sub(frames[i].centre,frames[0].centre),frames[0].forward);
          const point = k => at(frames[0],11*Math.cos(k*Math.PI/12),3+11*Math.sin(k*Math.PI/12),along);
          for(let k=0;k<24;k++) beam(point(k),point(k+1),.85,k%6===0 ? gold : orange);
          for(const k of [14,22]) {
            beam(point(k),foot(point(k)),1.02,steel);
            beam(foot(point(k)),V.madd(foot(point(k)),[0,1,0],1.25),2.6,scarlet);
          }
        }
      }
    }
    const roadFrame = p => ({ centre:[p.x,p.h,-p.z],right:[p.dz,0,p.dx],up:[0,1,0],forward:[p.dx,0,-p.dz] });
    model('ski-jumps',roadFrame(points[0]).centre);
    for(let i=0;i<points.length;i++) {
      const p=points[i], f=roadFrame(p);
      if (p.frame || p.curve) continue;
      if (p.jump===1) {
        for (const d of [3,5,7]) arrows(roadFrame(points[i-d]),gold);
        const lip=roadFrame(points[i+10]);
        for(const s of [-1,1]) {
          for (let k=0;k<10;k++) {
            const a=roadFrame(points[i+k]), b=roadFrame(points[i+k+1]);
            const x=s*7.96;
            quad(at(a,x,.05),at(b,x,.05),at(b,x,.45),at(a,x,.45),k%2 ? ink : gold);
            beam(at(a,x,.08),at(b,x,-.06),.16,steel);
            beam(at(b,x,.07),foot(at(b,x,0)),.39,steel);
          }
          for(let k=0;k<8;k++) beam(at(lip,s*8.15,k-3.6),at(lip,s*8.15,k-2.6),.42,k%2 ? white : orange);
          quad(at(lip,s*8.15,4.4),at(lip,s*8.15,3),at(lip,s*8.15,2.4,3),at(lip,s*8.15,3.8,3),gold);
        }
      }
      if (!p.jump && p.h>1.3 && i%4===0) {
        for(const s of [-1,1]) {
          beam(at(f,s*5.7,-.43),foot(at(f,s*5.7,0)),.87,steel);
          beam(at(f,s*5.7,-.61),foot(at(f,-s*5.7,0)),.38,orange);
        }
        beam(at(f,-7.9,-.47),at(f,7.9,-.47),1.2,scarlet);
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
    for (let i = 12; i < points.length - 6; i += 12) {
      const p = points[i];
      const gate = { x: p.x, y: p.h, z: -p.z, dx: p.dx, dz: -p.dz, halfWidth: halfWidth + 2 };
      if (!p.frame) gates.push(gate);
      else if (p.frame.distance > 3 && p.frame.distance < p.section.length - 3) {
        gates.push({ ...gate, section: p.section, distance: p.frame.distance });
      }
    }
    return gates;
  }

  root.StuntExStunts = { append, enter, step, decorate, editorSection, rampHeight, jumps, checkpoints };
})(globalThis);
