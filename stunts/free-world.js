'use strict';

(() => {
  // A repeatable patch of aggregate. Mipmaps filter the fine grain towards the horizon.
  function surfaceTexture(gravel) {
    const side = 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    const context = canvas.getContext('2d');
    const patch = context.createImageData(side, side);
    let seed = gravel ? 907 : 149;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < patch.data.length; i += 4) {
      const shade = Math.round(193 + random() * 61);
      patch.data.set([shade, shade, shade, 255], i);
    }
    context.putImageData(patch, 0, 0);
    if (gravel) {
      for (let i = 0; i < 340; i++) {
        const x = random() * side, y = random() * side, size = 1 + random() * 3;
        context.fillStyle = '#75655661';
        context.fillRect(x, y, size, size * .5);
        context.fillStyle = '#fff3ce65';
        context.fillRect(x, y - .7, size * .7, .7);
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  window.StuntExWorld = class StuntExWorld extends StuntsWorld {
    constructor(assets, renderer) {
      super(assets, renderer);
      this.setClassic(false);
      this.hemi.color.setHex(0xffefd9);
      this.hemi.groundColor.setHex(0xb7a58d);
      this.hemi.intensity = .84;
      this.sun.color.setHex(0xffe6c6);
      this.sun.intensity = .61;
      this.sun.position.set(-54, 74, 38);
      this.sun.shadow.mapSize.set(1024, 1024);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      const asphalt = surfaceTexture(false);
      this.gravel = surfaceTexture(true);
      const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      asphalt.anisotropy = this.gravel.anisotropy = anisotropy;
      this.asphalt = new THREE.MeshLambertMaterial({ map: asphalt, vertexColors: true, side: THREE.DoubleSide });
    }

    buildHorizon() {
      const material = new THREE.MeshBasicMaterial({ color: 0xfffcf8, side: THREE.BackSide, depthWrite: false, fog: false });
      const panorama = new THREE.TextureLoader().load('portal/canyon.webp', texture => {
        texture.wrapS = THREE.MirroredRepeatWrapping;
        texture.repeat.x = 2;
        material.map = texture;
        material.needsUpdate = true;
        this.horizonMesh.visible = true;
      });
      panorama.anisotropy = 4;
      this.horizonMesh = new THREE.Mesh(new THREE.CylinderGeometry(3400, 3400, 2650, 96, 1, true), material);
      this.horizonMesh.visible = false;
      this.horizonMesh.frustumCulled = false;
      this.horizonMesh.renderOrder = -3;
      this.scene.add(this.horizonMesh);
      this.scene.background = new THREE.Color(0x244d7c);
    }

    buildTrack(track) {
      const layout = super.buildTrack(track);
      this.scene.fog = new THREE.Fog(0xe4b18a, 440, 1900);
      let n = 0;
      for (const p of layout.place) {
        if (!this.A.shapes[p.shape]) continue;
        const group = this.track.children[n++];
        if (p.kind !== 'track') continue;
        const mesh = group.children[0], geometry = mesh.geometry;
        if (!geometry.getAttribute('uv')) {
          const positions = geometry.getAttribute('position');
          const uv = new Float32Array(positions.count * 2);
          for (let v = 0; v < positions.count; v++) {
            uv[2 * v] = (positions.getX(v) + p.x) * this.scale / 3;
            uv[2 * v + 1] = (positions.getZ(v) - p.z) * this.scale / 3;
          }
          geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        }
        mesh.material = this.asphalt;
        mesh.castShadow = false;
      }
      const ground = this.track.children.find(child => child.userData.ground);
      this.gravel.repeat.setScalar(400000 * this.scale / 4);
      ground.material.dispose();
      ground.material = new THREE.MeshLambertMaterial({ color: 0xdfaf79, map: this.gravel, depthWrite: false });
      ground.receiveShadow = true;
      return layout;
    }

    followCamera(camera) {
      const p = camera.position;
      this.horizonMesh.position.set(p.x, p.y + 1280, p.z);
      this.sun.target.position.copy(p);
      this.sun.position.set(p.x - 54, p.y + 74, p.z + 38);
    }
  };
})();
