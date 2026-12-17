// SKYWARD // 3D Flight Simulator
(() => {
  // ---------- Scene & Renderer ----------
  const canvas = document.getElementById('game-canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x6ec0f5);
  scene.fog = new THREE.FogExp2(0x88c9f2, 0.00075);

  const camera = new THREE.PerspectiveCamera(
    65,
    window.innerWidth / window.innerHeight,
    0.5,
    3500
  );

  // ---------- Lighting ----------
  const hemiLight = new THREE.HemisphereLight(0xdcf0ff, 0x2e5b7a, 0.9);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4d6, 1.35);
  sunLight.position.set(280, 420, 180);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 50;
  sunLight.shadow.camera.far = 1400;
  const d = 400;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  scene.add(sunLight);

  // Sun disc
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(32, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
  );
  sunDisc.position.set(800, 950, 500);
  scene.add(sunDisc);

  // ---------- Ocean ----------
  const oceanGeo = new THREE.PlaneGeometry(5000, 5000, 1, 1);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x0b6399,
    roughness: 0.25,
    metalness: 0.2,
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = 0;
  ocean.receiveShadow = true;
  scene.add(ocean);

  // ---------- Terrain Height Function ----------
  const islands = [
    { x: 0, z: 0, r: 190, h: 12, flatRunway: true },
    { x: 420, z: -380, r: 180, h: 95 },
    { x: -460, z: -520, r: 210, h: 125 },
    { x: 640, z: 260, r: 165, h: 80 },
    { x: -620, z: 280, r: 195, h: 110 },
    { x: 100, z: -900, r: 240, h: 150 },
    { x: -180, z: 760, r: 175, h: 88 },
  ];

  function getTerrainHeight(x, z) {
    let maxH = -8;
    for (const isl of islands) {
      const dx = x - isl.x;
      const dz = z - isl.z;
      const dist = Math.hypot(dx, dz);
      if (dist < isl.r) {
        const t = 1 - dist / isl.r;
        let h = isl.h * Math.pow(t, 1.6);
        // Gentle ridge noise
        h += Math.sin(x * 0.03) * Math.cos(z * 0.03) * 6 * t;
        if (isl.flatRunway && Math.abs(x) < 35 && Math.abs(z) < 130) {
          h = 6;
        }
        if (h > maxH) maxH = h;
      }
    }
    return maxH;
  }

  // ---------- Build Islands ----------
  function buildIslands() {
    islands.forEach((isl) => {
      const segs = 24;
      const size = isl.r * 2.2;
      const geo = new THREE.PlaneGeometry(size, size, segs, segs);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      const colors = [];
      const color = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i) + isl.x;
        const vz = pos.getZ(i) + isl.z;
        const h = getTerrainHeight(vx, vz);
        pos.setY(i, h);

        if (h < 1.5) color.setHex(0xd8c38a); // sand
        else if (h < 38) color.setHex(0x3a8f49); // grass
        else if (h < 78) color.setHex(0x5f6b64); // rock
        else color.setHex(0xeef6fb); // snow peak
        colors.push(color.r, color.g, color.b);
      }

      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.9,
          flatShading: true,
        })
      );
      mesh.position.set(isl.x, 0, isl.z);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      scene.add(mesh);

      // Low-poly trees
      const treeCount = isl.flatRunway ? 26 : 36;
      for (let t = 0; t < treeCount; t++) {
        const angle = Math.random() * Math.PI * 2;
        const rad = Math.random() * isl.r * 0.72;
        const tx = isl.x + Math.cos(angle) * rad;
        const tz = isl.z + Math.sin(angle) * rad;
        if (isl.flatRunway && Math.abs(tx) < 42 && Math.abs(tz) < 135) continue;
        const ty = getTerrainHeight(tx, tz);
        if (ty < 3 || ty > 48) continue;

        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.6, 0.9, 4, 5),
          new THREE.MeshStandardMaterial({ color: 0x6b4a2b })
        );
        trunk.position.y = 2;
        const foliage = new THREE.Mesh(
          new THREE.ConeGeometry(3.6, 9, 6),
          new THREE.MeshStandardMaterial({ color: 0x266b38, flatShading: true })
        );
        foliage.position.y = 7;
        tree.add(trunk, foliage);
        tree.position.set(tx, ty, tz);
        scene.add(tree);
      }
    });
  }
  buildIslands();

  // ---------- Runway, Hangar & Tower ----------
  function buildAirport() {
    const runway = new THREE.Mesh(
      new THREE.BoxGeometry(22, 0.4, 210),
      new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.95 })
    );
    runway.position.set(0, 6.2, 0);
    runway.receiveShadow = true;
    scene.add(runway);

    // Center dashed markings
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf4f6f8 });
    for (let z = -90; z <= 90; z += 18) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 9), stripeMat);
      stripe.position.set(0, 6.42, z);
      scene.add(stripe);
    }

    // Edge lights
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    for (let z = -95; z <= 95; z += 19) {
      [-12, 12].forEach((x) => {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 6), lightMat);
        bulb.position.set(x, 6.8, z);
        scene.add(bulb);
      });
    }

    // Hangar
    const hangar = new THREE.Mesh(
      new THREE.BoxGeometry(20, 10, 26),
      new THREE.MeshStandardMaterial({ color: 0xc8d2dc, roughness: 0.6 })
    );
    hangar.position.set(28, 11, -30);
    hangar.castShadow = true;
    scene.add(hangar);

    // Control Tower
    const towerBase = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 4, 22, 8),
      new THREE.MeshStandardMaterial({ color: 0xdce3ea })
    );
    towerBase.position.set(28, 17, 18);
    const towerTop = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 4.2, 5.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b8ec2, metalness: 0.4, roughness: 0.2 })
    );
    towerTop.position.set(28, 30, 18);
    scene.add(towerBase, towerTop);
  }
  buildAirport();

  // ---------- Clouds ----------
  const clouds = [];
  for (let i = 0; i < 42; i++) {
    const cloud = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1,
      transparent: true,
      opacity: 0.88,
    });
    const puffs = 3 + Math.floor(Math.random() * 3);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(10 + Math.random() * 12, 7, 7),
        mat
      );
      puff.position.set((p - 1.5) * 12, Math.random() * 4, (Math.random() - 0.5) * 10);
      puff.scale.y = 0.55;
      cloud.add(puff);
    }
    cloud.position.set(
      (Math.random() - 0.5) * 2200,
      140 + Math.random() * 140,
      (Math.random() - 0.5) * 2200
    );
    scene.add(cloud);
    clouds.push(cloud);
  }

  // ---------- Aircraft ----------
  const plane = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, metalness: 0.25, roughness: 0.35 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xff5a36, metalness: 0.3, roughness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x2a76a8, metalness: 0.6, roughness: 0.15 });

  // Fuselage (nose pointing -Z)
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 7.2), bodyMat);
  fuselage.castShadow = true;
  plane.add(fuselage);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.4, 8), accentMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -4.8;
  plane.add(nose);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.85, 2.5), glassMat);
  canopy.position.set(0, 0.9, -0.5);
  plane.add(canopy);

  // Wings
  const wing = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.25, 2.0), bodyMat);
  wing.position.set(0, -0.1, -0.3);
  wing.castShadow = true;
  plane.add(wing);

  const tipGeo = new THREE.BoxGeometry(0.9, 0.28, 2.05);
  const leftTip = new THREE.Mesh(tipGeo, accentMat);
  leftTip.position.set(-6.1, -0.1, -0.3);
  const rightTip = leftTip.clone();
  rightTip.position.x = 6.1;
  plane.add(leftTip, rightTip);

  // Tail
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.2, 1.2), bodyMat);
  hStab.position.set(0, 0.2, 3.2);
  const vStab = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.1, 1.4), accentMat);
  vStab.position.set(0, 1.1, 3.2);
  plane.add(hStab, vStab);

  // Propeller
  const propeller = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.24, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x1e242b })
  );
  propeller.position.set(0, 0, -6.05);
  plane.add(propeller);

  // Boost Flame
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.65, 3.2, 8),
    new THREE.MeshBasicMaterial({ color: 0xffb703 })
  );
  flame.rotation.x = Math.PI / 2;
  flame.position.set(0, 0, 5.1);
  flame.visible = false;
  plane.add(flame);

  scene.add(plane);

  // ---------- Sky Rings & Particles ----------
  let activeRing = null;
  let ringsCollected = 0;
  const particles = [];

  function spawnRing() {
    if (activeRing) scene.remove(activeRing);
    const angle = Math.random() * Math.PI * 2;
    const dist = 260 + Math.random() * 480;
    const rx = Math.max(-750, Math.min(750, plane.position.x + Math.cos(angle) * dist));
    const rz = Math.max(-750, Math.min(750, plane.position.z + Math.sin(angle) * dist));
    const groundY = Math.max(0, getTerrainHeight(rx, rz));
    const ry = groundY + 45 + Math.random() * 75;

    activeRing = new THREE.Mesh(
      new THREE.TorusGeometry(18, 1.6, 12, 32),
      new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xff9f1c,
        emissiveIntensity: 0.6,
        metalness: 0.5,
        roughness: 0.2,
      })
    );
    activeRing.position.set(rx, ry, rz);
    activeRing.lookAt(plane.position.x, ry, plane.position.z);
    scene.add(activeRing);
  }

  function spawnBurst(pos) {
    const geo = new THREE.BoxGeometry(1.2, 1.2, 1.2);
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffd166 : 0xffffff });
      const p = new THREE.Mesh(geo, mat);
      p.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 60,
        (Math.random() - 0.5) * 60,
        (Math.random() - 0.5) * 60
      );
      scene.add(p);
      particles.push({ mesh: p, vel, life: 1.0 });
    }
  }

  // ---------- Web Audio Engine ----------
  let audioCtx = null;
  let engineOsc = null;
  let engineGain = null;
  let isMuted = false;

  function initAudio() {
    if (audioCtx) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    audioCtx = new AudioContext();
    engineOsc = audioCtx.createOscillator();
    engineGain = audioCtx.createGain();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    engineGain.gain.value = 0.0;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;

    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(audioCtx.destination);
    engineOsc.start();
  }

  function playChime() {
    if (!audioCtx || isMuted) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1046.5, audioCtx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.46);
  }

  function playCrashSound() {
    if (!audioCtx || isMuted) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(140, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(32, audioCtx.currentTime + 0.5);
    gain.gain.setValueAtTime(0.22, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.55);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.56);
  }

  // ---------- Game State & Controls ----------
  let started = false;
  let crashed = false;
  let throttle = 0.0;
  let speed = 0.0;
  let cameraMode = 0; // 0: Chase, 1: Cockpit, 2: Orbit
  const camNames = ['CHASE', 'COCKPIT', 'ORBIT'];
  const keys = {};

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'KeyC' && started) {
      cameraMode = (cameraMode + 1) % 3;
      document.getElementById('cam-val').textContent = camNames[cameraMode];
    }
    if (e.code === 'KeyR' && started) {
      resetAircraft();
    }
    if (['ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  // Touch buttons
  document.querySelectorAll('.touch-btn').forEach((btn) => {
    const code = btn.dataset.key;
    btn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      keys[code] = true;
    });
    btn.addEventListener('touchend', (e) => {
      e.preventDefault();
      keys[code] = false;
    });
  });

  // UI Buttons
  const titleScreen = document.getElementById('title-screen');
  const crashScreen = document.getElementById('crash-screen');
  const hud = document.getElementById('hud');

  document.getElementById('start-btn').addEventListener('click', () => {
    initAudio();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    started = true;
    titleScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    resetAircraft();
  });

  document.getElementById('restart-btn').addEventListener('click', () => {
    crashScreen.classList.add('hidden');
    resetAircraft();
  });

  document.getElementById('mute-btn').addEventListener('click', (e) => {
    isMuted = !isMuted;
    e.target.textContent = isMuted ? '🔇' : '🔊';
  });

  document.getElementById('cam-btn').addEventListener('click', () => {
    cameraMode = (cameraMode + 1) % 3;
    document.getElementById('cam-val').textContent = camNames[cameraMode];
  });

  document.getElementById('reset-btn').addEventListener('click', resetAircraft);

  document.getElementById('controls-toggle').addEventListener('click', () => {
    document.getElementById('controls-body').classList.toggle('hidden');
  });

  function resetAircraft() {
    crashed = false;
    plane.position.set(0, 8.2, 85);
    plane.quaternion.identity();
    throttle = 0.35;
    speed = 24;
    ringsCollected = 0;
    document.getElementById('rings-val').textContent = '0';
    spawnRing();
  }

  function triggerCrash(reason) {
    if (crashed) return;
    crashed = true;
    playCrashSound();
    document.getElementById('crash-reason').textContent = reason;
    document.getElementById('final-rings').textContent = String(ringsCollected);
    crashScreen.classList.remove('hidden');
  }

  // ---------- Main Loop ----------
  const clock = new THREE.Clock();
  const qPitch = new THREE.Quaternion();
  const qRoll = new THREE.Quaternion();
  const qYaw = new THREE.Quaternion();
  const xAxis = new THREE.Vector3(1, 0, 0);
  const yAxis = new THREE.Vector3(0, 1, 0);
  const zAxis = new THREE.Vector3(0, 0, 1);
  let orbitAngle = 0;

  // Initial preview pose
  plane.position.set(0, 8.2, 85);

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);

    // Drift clouds gently
    clouds.forEach((c) => {
      c.position.x += dt * 4;
      if (c.position.x > 1100) c.position.x = -1100;
    });

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt * 1.4;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(Math.max(0.01, p.life));
      if (p.life <= 0) {
        scene.remove(p.mesh);
        particles.splice(i, 1);
      }
    }

    if (started && !crashed) {
      // Throttle
      if (keys.ArrowUp) throttle = Math.min(1, throttle + dt * 0.65);
      if (keys.ArrowDown) throttle = Math.max(0, throttle - dt * 0.65);

      const boosting = keys.ShiftLeft || keys.ShiftRight;
      const targetSpeed = throttle * 95 + (boosting ? 55 : 0);
      speed += (targetSpeed - speed) * Math.min(1, dt * 1.4);

      flame.visible = boosting && throttle > 0.1;
      if (flame.visible) flame.scale.y = 0.8 + Math.random() * 0.6;
      propeller.rotation.z += dt * (8 + speed * 0.6);

      // Controls: Pitch, Roll, Yaw
      const controlAuthority = Math.min(1, speed / 35);
      const pitchInput = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0);
      const rollInput = (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0);
      const yawInput = (keys.KeyQ ? 1 : 0) - (keys.KeyE ? 1 : 0);

      qPitch.setFromAxisAngle(xAxis, pitchInput * 1.35 * controlAuthority * dt);
      qRoll.setFromAxisAngle(zAxis, rollInput * 2.1 * controlAuthority * dt);
      qYaw.setFromAxisAngle(yAxis, yawInput * 1.1 * controlAuthority * dt);

      plane.quaternion.multiply(qPitch).multiply(qRoll).multiply(qYaw).normalize();

      // Forward movement
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(plane.quaternion);
      plane.position.addScaledVector(forward, speed * dt);

      // Gentle stall gravity when too slow
      const stalling = speed < 24 && plane.position.y > 10;
      if (stalling) {
        plane.position.y -= (24 - speed) * 0.6 * dt;
      }

      // World boundary gentle turnback
      if (Math.hypot(plane.position.x, plane.position.z) > 1250) {
        plane.position.multiplyScalar(0.99);
      }

      // Ring collection
      if (activeRing) {
        activeRing.rotation.z += dt * 0.9;
        if (plane.position.distanceTo(activeRing.position) < 22) {
          ringsCollected++;
          document.getElementById('rings-val').textContent = String(ringsCollected);
          spawnBurst(activeRing.position);
          playChime();
          spawnRing();
        }
      }

      // Ground / Ocean collision
      const terrainH = getTerrainHeight(plane.position.x, plane.position.z);
      const onRunway =
        Math.abs(plane.position.x) < 12 &&
        Math.abs(plane.position.z) < 105 &&
        terrainH <= 6.5;

      if (plane.position.y <= 1.2) {
        triggerCrash('Ocean impact detected');
      } else if (plane.position.y < terrainH + 2.0) {
        if (onRunway && speed < 65) {
          plane.position.y = terrainH + 2.0;
        } else {
          triggerCrash('Terrain impact detected');
        }
      }

      // Engine Audio
      if (engineOsc && engineGain) {
        engineOsc.frequency.value = 48 + speed * 1.15 + (boosting ? 35 : 0);
        engineGain.gain.value = isMuted ? 0 : 0.04 + throttle * 0.06;
      }

      // HUD Updates
      const euler = new THREE.Euler().setFromQuaternion(plane.quaternion, 'YXZ');
      const heading = ((Math.round((-euler.y * 180) / Math.PI) % 360) + 360) % 360;
      document.getElementById('hdg-val').textContent = `${String(heading).padStart(3, '0')}°`;
      document.getElementById('spd-val').textContent = String(Math.round(speed * 2.1));
      document.getElementById('alt-val').textContent = String(Math.round(Math.max(0, plane.position.y * 3.28)));
      document.getElementById('thr-val').textContent = `${Math.round(throttle * 100)}%`;
      document.getElementById('throttle-bar').style.height = `${Math.round(throttle * 100)}%`;

      document.getElementById('stall-warning').classList.toggle('hidden', !stalling);
      document.getElementById('boost-indicator').classList.toggle('hidden', !flame.visible);

      // Artificial horizon
      const pitchDeg = (euler.x * 180) / Math.PI;
      const rollDeg = (euler.z * 180) / Math.PI;
      document.getElementById('horizon-pitch').style.transform =
        `rotate(${-rollDeg}deg) translateY(${pitchDeg * 2.2}px)`;

      // Waypoint arrow & distance
      if (activeRing) {
        const dist = Math.round(plane.position.distanceTo(activeRing.position));
        document.getElementById('dist-val').textContent = String(dist);
        const toRing = activeRing.position.clone().sub(plane.position);
        const localDir = toRing.applyQuaternion(plane.quaternion.clone().invert());
        const arrowAngle = Math.atan2(localDir.x, -localDir.z);
        document.getElementById('waypoint-arrow').style.transform =
          `rotate(${arrowAngle}rad)`;
      }
    } else if (engineGain) {
      engineGain.gain.value = 0;
    }

    // Camera Positioning
    if (!started) {
      orbitAngle += dt * 0.22;
      camera.position.set(
        plane.position.x + Math.sin(orbitAngle) * 28,
        plane.position.y + 9,
        plane.position.z + Math.cos(orbitAngle) * 28
      );
      camera.lookAt(plane.position);
    } else if (cameraMode === 0) {
      // Chase
      const chaseOffset = new THREE.Vector3(0, 5.2, 16.5).applyQuaternion(plane.quaternion);
      camera.position.lerp(plane.position.clone().add(chaseOffset), Math.min(1, dt * 8));
      const lookAhead = new THREE.Vector3(0, 0.8, -25).applyQuaternion(plane.quaternion);
      camera.lookAt(plane.position.clone().add(lookAhead));
    } else if (cameraMode === 1) {
      // Cockpit
      const eyeOffset = new THREE.Vector3(0, 1.3, -1.2).applyQuaternion(plane.quaternion);
      camera.position.copy(plane.position).add(eyeOffset);
      const lookAhead = new THREE.Vector3(0, 1.0, -40).applyQuaternion(plane.quaternion);
      camera.lookAt(plane.position.clone().add(lookAhead));
    } else {
      // Orbit
      orbitAngle += dt * 0.45;
      camera.position.set(
        plane.position.x + Math.sin(orbitAngle) * 26,
        plane.position.y + 8,
        plane.position.z + Math.cos(orbitAngle) * 26
      );
      camera.lookAt(plane.position);
    }

    renderer.render(scene, camera);
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  animate();
})();
