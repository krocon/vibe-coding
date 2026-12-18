import * as THREE from 'three';

export type ColorScheme = 'light' | 'dark';

export interface AppleIIcRig {
  root: THREE.Group;
  screenMesh: THREE.Mesh;
  crtBulgeUniform: { value: number };
  diskLedMaterial: THREE.MeshStandardMaterial;
  powerLedMaterial: THREE.MeshStandardMaterial;
  setDiskActivity: (intensity: number) => void;
  setPhosphorTint: (mode: 'green' | 'amber') => void;
  setColorScheme: (scheme: ColorScheme) => void;
  dispose: () => void;
}

/**
 * Rounded rectangle THREE.Shape centered at (0, 0).
 */
function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw, hh);
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

/**
 * Generates a high-contrast dark-studio softbox Environment Map so Snow White
 * ABS plastic, brushed bevels, grey keycaps, and curved CRT glass look photorealistic.
 */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#09100b');

  // Overhead wide diffused studio softbox
  const topBox = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 18),
    new THREE.MeshBasicMaterial({ color: '#f5f6f2', side: THREE.DoubleSide }),
  );
  topBox.position.set(0, 11, 2.5);
  topBox.rotation.x = Math.PI / 2;
  envScene.add(topBox);

  // Front-left key strip softbox (gives crisp edge highlights on keyboard & monitor ribs)
  const leftStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 9),
    new THREE.MeshBasicMaterial({ color: '#dbe3dc', side: THREE.DoubleSide }),
  );
  leftStrip.position.set(-11, 4.5, 5);
  leftStrip.rotation.y = Math.PI / 2.2;
  envScene.add(leftStrip);

  // Right rim strip softbox (separates Snow White right flank & floppy latch from dark space)
  const rightStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 9),
    new THREE.MeshBasicMaterial({ color: '#e8efe9', side: THREE.DoubleSide }),
  );
  rightStrip.position.set(11, 4, 2);
  rightStrip.rotation.y = -Math.PI / 2;
  envScene.add(rightStrip);

  // Subtle top-back separation kicker
  const backKicker = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 6),
    new THREE.MeshBasicMaterial({ color: '#c4d4c7', side: THREE.DoubleSide }),
  );
  backKicker.position.set(0, 7, -10);
  envScene.add(backKicker);

  // Dark subtle floor bounce
  const floorCard = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 26),
    new THREE.MeshBasicMaterial({ color: '#0f1b13', side: THREE.DoubleSide }),
  );
  floorCard.position.set(0, -8, 0);
  floorCard.rotation.x = -Math.PI / 2;
  envScene.add(floorCard);

  const envRT = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return envRT.texture;
}

/**
 * Draws the classic 1984 six-color rainbow Apple silhouette onto any 2D canvas context.
 */
function drawRainbowApple(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number): void {
  const stripes = ['#61bb46', '#fdb827', '#f5821f', '#e03a3e', '#963d97', '#009ddc'];
  ctx.save();
  ctx.translate(cx - 42 * scale, cy - 46 * scale);
  ctx.scale(scale, scale);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(32, 22);
  ctx.bezierCurveTo(22, 14, 5, 18, 5, 41);
  ctx.bezierCurveTo(5, 65, 19, 86, 31, 86);
  ctx.bezierCurveTo(37, 86, 40, 82, 45, 82);
  ctx.bezierCurveTo(50, 82, 53, 86, 59, 86);
  ctx.bezierCurveTo(70, 86, 80, 68, 82, 57);
  ctx.bezierCurveTo(68, 52, 66, 33, 79, 26);
  ctx.bezierCurveTo(73, 17, 61, 14, 52, 18);
  ctx.bezierCurveTo(46, 21, 41, 21, 32, 22);
  ctx.closePath();
  ctx.clip();

  const stripeH = 74 / stripes.length;
  stripes.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(0, 14 + i * stripeH, 90, stripeH + 1.5);
  });
  ctx.restore();

  // Classic leaf
  ctx.fillStyle = '#61bb46';
  ctx.beginPath();
  ctx.ellipse(50, 10, 9.5, 5.2, -0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Standalone transparent rainbow Apple badge texture (used on Monitor //c bottom-left bezel
 * and Apple //c rear-left deck corner — matching the real photos with no sticker rectangle!).
 */
function createRainbowAppleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  drawRainbowApple(ctx, 128, 134, 2.35);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Embossed "//c" logo decal for the rear-right corner of the Apple //c top deck (Photos 1 & 2).
 */
function createIIcLogoTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);
  ctx.fillStyle = '#7c7b74';
  ctx.font = 'italic 700 84px "Helvetica Neue", Helvetica, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText('//c', 128, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * High-resolution top control-strip graphics matching Photo 3 verbatim:
 * "reset" | "80/40" | "keyboard" on left, "disk use" | "power" on right.
 */
function createControlStripTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#4c4c46';
  ctx.font = 'italic 600 38px "Helvetica Neue", Helvetica, Arial, sans-serif';
  ctx.textBaseline = 'middle';

  // Left labels next to slanted controls
  ctx.fillText('reset', 92, 118);
  ctx.fillText('80/40', 380, 128);
  ctx.fillText('keyboard', 558, 128);

  // Right labels next to slanted LEDs
  ctx.fillText('disk use', 1560, 128);
  ctx.fillText('power', 1768, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Subtle ABS injection-molded matte plastic micro-grain bump texture.
 */
function createPlasticGrainTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let seed = 19840424;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) & 0xffffffff;
    const v = 123 + ((seed >>> 24) % 10);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

/**
 * Generates an individual crisp printed keycap top texture in Apple Univers Condensed Italic
 * (exact 1984 Apple //c look from Photo 3!).
 */
function createKeycapAtlasTexture(keys: Array<{ top?: string; main?: string; icon?: 'open-apple' | 'solid-apple' }>): {
  texture: THREE.CanvasTexture;
  cols: number;
  rows: number;
} {
  const cols = 8;
  const rows = 8;
  const cell = 128;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cell;
  canvas.height = rows * cell;
  const ctx = canvas.getContext('2d')!;

  // Base cool stone-grey Apple //c keycap top surface (matching contrast of Photos 1 & 3!)
  ctx.fillStyle = '#a8aaa6';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  keys.forEach((k, idx) => {
    const cx = (idx % cols) * cell;
    const cy = Math.floor(idx / cols) * cell;

    // Subtle cylindrical concave top highlight gradient per keycap
    const grad = ctx.createLinearGradient(cx, cy, cx, cy + cell);
    grad.addColorStop(0, '#b1b3af');
    grad.addColorStop(0.55, '#a2a4a0');
    grad.addColorStop(1, '#acaeaa');
    ctx.fillStyle = grad;
    ctx.fillRect(cx + 2, cy + 2, cell - 4, cell - 4);

    ctx.fillStyle = '#363834';
    ctx.textBaseline = 'top';

    if (k.icon === 'open-apple' || k.icon === 'solid-apple') {
      ctx.save();
      ctx.translate(cx + 32, cy + 32);
      ctx.scale(0.68, 0.68);
      ctx.beginPath();
      ctx.moveTo(32, 22);
      ctx.bezierCurveTo(22, 14, 5, 18, 5, 41);
      ctx.bezierCurveTo(5, 65, 19, 86, 31, 86);
      ctx.bezierCurveTo(37, 86, 40, 82, 45, 82);
      ctx.bezierCurveTo(50, 82, 53, 86, 59, 86);
      ctx.bezierCurveTo(70, 86, 80, 68, 82, 57);
      ctx.bezierCurveTo(68, 52, 66, 33, 79, 26);
      ctx.bezierCurveTo(73, 17, 61, 14, 52, 18);
      ctx.bezierCurveTo(46, 21, 41, 21, 32, 22);
      ctx.closePath();
      if (k.icon === 'solid-apple') {
        ctx.fillStyle = '#363834';
        ctx.fill();
      } else {
        ctx.strokeStyle = '#363834';
        ctx.lineWidth = 6.5;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(50, 10, 9.5, 5, -0.7, 0, Math.PI * 2);
      ctx.fillStyle = '#363834';
      ctx.fill();
      ctx.restore();
      return;
    }

    if (k.top && k.main) {
      ctx.font = 'italic 600 28px "Helvetica Neue", Helvetica, Arial, sans-serif';
      ctx.fillText(k.top, cx + 18, cy + 16);
      ctx.font = 'italic 600 32px "Helvetica Neue", Helvetica, Arial, sans-serif';
      ctx.fillText(k.main, cx + 18, cy + 56);
    } else if (k.main) {
      const isWord = k.main.length > 2;
      ctx.font = isWord
        ? 'italic 600 24px "Helvetica Neue", Helvetica, Arial, sans-serif'
        : 'italic 600 40px "Helvetica Neue", Helvetica, Arial, sans-serif';
      ctx.fillText(k.main, cx + 16, isWord ? cy + 44 : cy + 26);
    }
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { texture: tex, cols, rows };
}

/**
 * Subtle studio ambient floor pool + tight chassis contact shadow for dark or light cyclorama.
 */
function createContactShadowTexture(scheme: ColorScheme): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  if (scheme === 'dark') {
    const glow = ctx.createRadialGradient(size * 0.5, size * 0.52, size * 0.14, size * 0.5, size * 0.52, size * 0.49);
    glow.addColorStop(0, 'rgba(42, 130, 68, 0.16)');
    glow.addColorStop(0.5, 'rgba(26, 84, 44, 0.08)');
    glow.addColorStop(0.82, 'rgba(12, 38, 20, 0.025)');
    glow.addColorStop(1, 'rgba(6, 10, 7, 0.0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.scale(1.12, 0.94);
    const ao = ctx.createRadialGradient(size * 0.446, size * 0.56, size * 0.04, size * 0.446, size * 0.56, size * 0.31);
    ao.addColorStop(0, 'rgba(0, 0, 0, 0.88)');
    ao.addColorStop(0.62, 'rgba(0, 0, 0, 0.46)');
    ao.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = ao;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();
  } else {
    // Crisp daylight studio contact shadow grounding Snow White ABS on light cyclorama
    ctx.save();
    ctx.scale(1.14, 0.96);
    const softPool = ctx.createRadialGradient(
      size * 0.44,
      size * 0.55,
      size * 0.05,
      size * 0.44,
      size * 0.55,
      size * 0.39,
    );
    softPool.addColorStop(0, 'rgba(24, 30, 26, 0.38)');
    softPool.addColorStop(0.45, 'rgba(24, 30, 26, 0.19)');
    softPool.addColorStop(0.76, 'rgba(24, 30, 26, 0.06)');
    softPool.addColorStop(1, 'rgba(24, 30, 26, 0.0)');
    ctx.fillStyle = softPool;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a single sculpted tapered keycap mesh with UV-mapped top face referencing
 * a specific cell inside the keycap legend atlas.
 */
function createSculptedKeyGeometry(
  width: number,
  depth: number,
  height: number,
  cellIdx: number,
  cols: number,
  rows: number,
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(width, height, depth);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;

  // Constant physical wall bevel per side (so wide Shift / Return / Spacebar share the exact
  // same crisp chamfer angle as 1u letter keys — matching Photo 3!)
  const insetX = Math.min(0.028, width * 0.14);
  const insetZ = Math.min(0.032, depth * 0.16);
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > 0) {
      const px = pos.getX(i);
      const pz = pos.getZ(i);
      pos.setX(i, Math.sign(px) * Math.max(0, Math.abs(px) - insetX));
      pos.setZ(i, Math.sign(pz) * Math.max(0, Math.abs(pz) - insetZ) - 0.01);
    }
  }
  geo.computeVertexNormals();

  // BoxGeometry face order: +x (0..3), -x (4..7), +y TOP (8..11), -y (12..15), +z (16..19), -z (20..23)
  const col = cellIdx % cols;
  const row = Math.floor(cellIdx / cols);
  const u0 = (col + 0.04) / cols;
  const u1 = (col + 0.96) / cols;
  const v1 = 1 - (row + 0.04) / rows;
  const v0 = 1 - (row + 0.96) / rows;

  // Map top face (+y) to the legend cell; map side skirts to a tiny uniform grey pixel in cell 63
  const blankU = (7 + 0.5) / cols;
  const blankV = 1 - (7 + 0.5) / rows;
  for (let i = 0; i < uv.count; i++) {
    if (i >= 8 && i <= 11) {
      const lu = uv.getX(i);
      const lv = uv.getY(i);
      uv.setXY(i, u0 + lu * (u1 - u0), v0 + lv * (v1 - v0));
    } else {
      uv.setXY(i, blankU, blankV);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Builds a photorealistic 1984 Apple //c + Apple Monitor //c + Cantilevered Monitor Stand //c
 * strictly modeled after the Hartmut Esslinger / Frog Design Snow White hardware references:
 *
 *  - CRT screen center sits at exact local (0, 0, 0) facing +Z (preserves Hero close-up framing).
 *  - Apple Monitor //c: crisp wide front bezel collar (rainbow Apple bottom-left, vertical green
 *    power LED slit bottom-right) stepping sharply into a narrower horizontally-ribbed rear cube!
 *  - Apple Monitor Stand //c: sleek bent sheet-metal cantilevered C-bracket wrapping cleanly around
 *    the rear of the Apple //c with flat bottom plate, crisp vertical spine, and top swivel shelf!
 *  - Apple //c Main Unit: tilted forward ~8° on its rear carry handle, featuring 26 front-to-back
 *    Frog Design top vents, slanted reset / 80/40 / keyboard / disk use / power strip, crisp
 *    printed-legend 63-key stone-grey keyboard with lower-left notch, signature grey thumb-latch
 *    5.25" right-side floppy drive, and detailed rear ports + green power switch!
 */
export function buildAppleIIcModel(crtMaterial: THREE.ShaderMaterial): AppleIIcRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const grainTex = track(createPlasticGrainTexture());
  const appleLogoTex = track(createRainbowAppleTexture());
  const iicLogoTex = track(createIIcLogoTexture());
  const controlStripTex = track(createControlStripTexture());

  // Authentic Snow White ("Fog") ABS plastic — tactile matte satin with subtle clearcoat
  const snowWhiteMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#ece9df',
      roughness: 0.42,
      metalness: 0.02,
      clearcoat: 0.09,
      clearcoatRoughness: 0.45,
      bumpMap: grainTex,
      bumpScale: 0.003,
      envMapIntensity: 0.92,
    }),
  );

  // Subtle shaded Snow White for Monitor //c recessed rear ribs & stand steel finish
  const standMetalMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#e2dfd5',
      roughness: 0.36,
      metalness: 0.14,
      clearcoat: 0.14,
      clearcoatRoughness: 0.35,
      envMapIntensity: 0.95,
    }),
  );

  const ribGrooveMat = track(
    new THREE.MeshStandardMaterial({
      color: '#c9c5b9',
      roughness: 0.65,
      metalness: 0.02,
    }),
  );

  // Floppy thumb-latch & accent grey (Photo 1, 2, 5!)
  const latchGreyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#9b9d99',
      roughness: 0.46,
      metalness: 0.04,
      clearcoat: 0.06,
      envMapIntensity: 0.75,
    }),
  );

  // Deep interior shadow matte (inside front-to-back top vents, floppy slot & keyboard wells)
  const darkSlotMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1b1d1b',
      roughness: 0.85,
      metalness: 0.04,
    }),
  );

  // Matte dark charcoal bezel recess framing the curved CRT glass
  const crtBezelMat = track(
    new THREE.MeshStandardMaterial({
      color: '#181b18',
      roughness: 0.56,
      metalness: 0.06,
      envMapIntensity: 0.5,
    }),
  );

  // Dark port hardware metal
  const portMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: '#5a5c58',
      roughness: 0.4,
      metalness: 0.65,
    }),
  );

  // Rear green power rocker switch (Photo 2!)
  const rearSwitchGreenMat = track(
    new THREE.MeshStandardMaterial({
      color: '#3c9954',
      roughness: 0.38,
      metalness: 0.05,
    }),
  );

  // Emissive front monitor power slit LED + chassis power LED
  const powerLedMaterial = track(
    new THREE.MeshStandardMaterial({
      color: '#19d654',
      emissive: new THREE.Color('#14e856'),
      emissiveIntensity: 2.0,
      roughness: 0.25,
    }),
  );

  // Emissive slanted "disk use" amber-red LED on the Apple //c top strip
  const diskLedMaterial = track(
    new THREE.MeshStandardMaterial({
      color: '#ff5226',
      emissive: new THREE.Color('#ff4418'),
      emissiveIntensity: 0.4,
      roughness: 0.25,
    }),
  );

  // =========================================================================
  // 1. APPLE MONITOR //c — TWO-PIECE TELESCOPING DESIGN (PHOTOS 4 & 5!)
  //    CRT center at exact local (0, 0, 0) facing +Z
  // =========================================================================
  const monitorGroup = new THREE.Group();
  root.add(monitorGroup);

  const screenW = 3.24;
  const screenH = 2.42;

  // --- 1A. Front Bezel Collar (crisp rectangular faceplate with tight chamfered corners) ---
  const frontOuter = roundedRectShape(4.02, 3.26, 0.22);
  const frontHole = roundedRectShape(screenW + 0.1, screenH + 0.1, 0.18);
  frontOuter.holes.push(frontHole);

  const frontCollarGeo = track(
    new THREE.ExtrudeGeometry(frontOuter, {
      depth: 0.92,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.08,
      bevelSegments: 5,
      curveSegments: 24,
    }),
  );
  frontCollarGeo.translate(0, -0.05, -0.82);
  const frontCollar = new THREE.Mesh(frontCollarGeo, snowWhiteMat);
  frontCollar.castShadow = true;
  frontCollar.receiveShadow = true;
  monitorGroup.add(frontCollar);

  // Recessed dark bezel inner lip tightly surrounding the curved CRT tube
  const innerBezelOuter = roundedRectShape(screenW + 0.22, screenH + 0.2, 0.2);
  const innerBezelHole = roundedRectShape(screenW - 0.02, screenH - 0.02, 0.16);
  innerBezelOuter.holes.push(innerBezelHole);
  const innerBezelGeo = track(
    new THREE.ExtrudeGeometry(innerBezelOuter, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 3,
      curveSegments: 20,
    }),
  );
  innerBezelGeo.translate(0, 0, -0.35);
  const innerBezel = new THREE.Mesh(innerBezelGeo, crtBezelMat);
  monitorGroup.add(innerBezel);

  // Dark tube backing behind screen mesh
  const screenBacking = new THREE.Mesh(
    track(new THREE.PlaneGeometry(screenW + 0.24, screenH + 0.24)),
    crtBezelMat,
  );
  screenBacking.position.set(0, 0, -0.22);
  monitorGroup.add(screenBacking);

  // Bottom-left crisp rainbow Apple logo embedded directly on the bezel (Photos 4 & 5!)
  const appleDecalMat = track(
    new THREE.MeshStandardMaterial({
      map: appleLogoTex,
      transparent: true,
      roughness: 0.35,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  const monitorApple = new THREE.Mesh(track(new THREE.PlaneGeometry(0.28, 0.28)), appleDecalMat);
  monitorApple.position.set(-1.58, -1.44, 0.195);
  monitorGroup.add(monitorApple);

  // Bottom-right VERTICAL glowing green power LED slit (signature Monitor //c detail in Photos 4 & 5!)
  const ledSlotRecess = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.26, 0.03)), darkSlotMat);
  ledSlotRecess.position.set(1.42, -1.45, 0.185);
  monitorGroup.add(ledSlotRecess);

  const monitorPowerSlit = new THREE.Mesh(track(new THREE.BoxGeometry(0.038, 0.22, 0.032)), powerLedMaterial);
  monitorPowerSlit.position.set(1.42, -1.45, 0.192);
  monitorGroup.add(monitorPowerSlit);

  // Subtle contrast/brightness thumb-lever protruding under right lower corner (Photo 4!)
  const monitorThumbKnob = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.14, 0.18, 0.26)),
    snowWhiteMat,
  );
  monitorThumbKnob.position.set(1.88, -1.62, -0.58);
  monitorThumbKnob.rotation.z = -0.3;
  monitorGroup.add(monitorThumbKnob);

  // --- 1B. Smaller Stepped-In Rear Cube Enclosure with Fine Horizontal Frog-Design Ribs (Photos 4 & 5!) ---
  const rearW = 3.12;
  const rearH = 2.46;
  const rearDepth = 1.92;
  const rearCenterY = 0.02;
  const rearStartZ = -0.84;

  const rearCubeShape = roundedRectShape(rearW, rearH, 0.12);
  const rearCubeGeo = track(
    new THREE.ExtrudeGeometry(rearCubeShape, {
      depth: rearDepth,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3,
      curveSegments: 14,
    }),
  );
  rearCubeGeo.translate(0, rearCenterY, rearStartZ - rearDepth);
  const rearCube = new THREE.Mesh(rearCubeGeo, snowWhiteMat);
  rearCube.castShadow = true;
  rearCube.receiveShadow = true;
  monitorGroup.add(rearCube);

  // 13 crisp horizontal shallow louver grooves wrapping cleanly along left, right & top of rear cube (Photo 4 & 5!)
  const sideRibGeo = track(new THREE.BoxGeometry(0.028, 0.026, rearDepth - 0.14));
  const ribCount = 13;
  for (let i = 0; i < ribCount; i++) {
    const ry = rearCenterY - rearH * 0.42 + (i / (ribCount - 1)) * (rearH * 0.84);
    const ribL = new THREE.Mesh(sideRibGeo, ribGrooveMat);
    ribL.position.set(-rearW / 2 - 0.048, ry, rearStartZ - rearDepth * 0.5);
    monitorGroup.add(ribL);

    const ribR = new THREE.Mesh(sideRibGeo, ribGrooveMat);
    ribR.position.set(rearW / 2 + 0.048, ry, rearStartZ - rearDepth * 0.5);
    monitorGroup.add(ribR);
  }
  // Top horizontal grooves across rear cube
  const topRearRibGeo = track(new THREE.BoxGeometry(rearW - 0.24, 0.024, 0.026));
  for (let i = 0; i < 10; i++) {
    const rz = rearStartZ - 0.22 - i * 0.16;
    const ribT = new THREE.Mesh(topRearRibGeo, ribGrooveMat);
    ribT.position.set(0, rearCenterY + rearH / 2 + 0.048, rz);
    monitorGroup.add(ribT);
  }
  // Small side recessed sliding control tab near upper-front of rear cube (visible in Photo 4!)
  const sideTab = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.12, 0.34)), ribGrooveMat);
  sideTab.position.set(rearW / 2 + 0.042, rearCenterY + rearH * 0.36, rearStartZ - 0.32);
  monitorGroup.add(sideTab);

  // --- 1C. Curved 4:3 CRT Phosphor Screen + Physical Glass Reflection Sheen ---
  const screenGeo = track(new THREE.PlaneGeometry(screenW, screenH, 40, 32));
  const posAttr = screenGeo.attributes.position as THREE.BufferAttribute;
  const domeHeights = new Float32Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    const nx = posAttr.getX(i) / (screenW * 0.5);
    const ny = posAttr.getY(i) / (screenH * 0.5);
    const r2 = nx * nx + ny * ny;
    domeHeights[i] = Math.max(0, 1 - r2 * 0.46) * 0.32;
  }
  screenGeo.setAttribute('aDome', new THREE.BufferAttribute(domeHeights, 1));

  const crtBulgeUniform = crtMaterial.uniforms.uBulge as { value: number };
  const screenMesh = new THREE.Mesh(screenGeo, crtMaterial);
  screenMesh.position.set(0, 0, -0.02);
  monitorGroup.add(screenMesh);

  // Subtle curved outer glass specular sheen so orbiting catches authentic studio glass highlights
  const glassGeo = track(new THREE.PlaneGeometry(screenW - 0.04, screenH - 0.04, 24, 20));
  const gPos = glassGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < gPos.count; i++) {
    const nx = gPos.getX(i) / (screenW * 0.5);
    const ny = gPos.getY(i) / (screenH * 0.5);
    gPos.setZ(i, Math.max(0, 1 - (nx * nx + ny * ny) * 0.46) * 0.09);
  }
  glassGeo.computeVertexNormals();
  const glassSheenMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.065,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      depthWrite: false,
    }),
  );
  const glassSheen = new THREE.Mesh(glassGeo, glassSheenMat);
  glassSheen.position.set(0, 0, 0.09);
  monitorGroup.add(glassSheen);

  // =========================================================================
  // 2. ICONIC APPLE MONITOR STAND //c — SLEEK BENT SHEET-METAL C-BRACKET (PHOTOS 4 & 5!)
  // =========================================================================
  const standGroup = new THREE.Group();
  root.add(standGroup);

  // Compact pivot cradle connecting the Monitor //c underside to the top horizontal shelf
  const pivotNeck = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.62, 0.54, 0.3, 28)),
    snowWhiteMat,
  );
  pivotNeck.position.set(0, -1.68, -1.16);
  pivotNeck.castShadow = true;
  pivotNeck.receiveShadow = true;
  standGroup.add(pivotNeck);

  const pivotWasher = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.7, 0.7, 0.04, 28)),
    latchGreyMat,
  );
  pivotWasher.position.set(0, -1.82, -1.16);
  standGroup.add(pivotWasher);

  // Crisp architectural bent-metal cantilevered C-profile (tight 90° radii, thin slab like Photos 4 & 5!)
  // Drawn in X-Y plane where negative X becomes negative Z (BEHIND computer) via rotateY(-PI/2).
  const tPlate = 0.13;
  const topY = -1.86;
  const botY = -3.92;
  const backX = -2.74;
  const frontTopX = -0.36;
  const frontBotX = 1.48;
  const bendR = 0.16;

  const cStandShape = new THREE.Shape();
  // Outer perimeter (clockwise)
  cStandShape.moveTo(frontTopX, topY);
  cStandShape.lineTo(backX + bendR, topY);
  cStandShape.quadraticCurveTo(backX, topY, backX, topY - bendR);
  cStandShape.lineTo(backX, botY + bendR);
  cStandShape.quadraticCurveTo(backX, botY, backX + bendR, botY);
  cStandShape.lineTo(frontBotX, botY);
  cStandShape.lineTo(frontBotX, botY + tPlate);
  // Inner perimeter (returning up)
  cStandShape.lineTo(backX + tPlate + bendR * 0.5, botY + tPlate);
  cStandShape.quadraticCurveTo(
    backX + tPlate,
    botY + tPlate,
    backX + tPlate,
    botY + tPlate + bendR * 0.5,
  );
  cStandShape.lineTo(backX + tPlate, topY - tPlate - bendR * 0.5);
  cStandShape.quadraticCurveTo(
    backX + tPlate,
    topY - tPlate,
    backX + tPlate + bendR * 0.5,
    topY - tPlate,
  );
  cStandShape.lineTo(frontTopX, topY - tPlate);
  cStandShape.closePath();

  const standWidth = 2.66;
  const cStandGeo = track(
    new THREE.ExtrudeGeometry(cStandShape, {
      depth: standWidth,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 3,
      curveSegments: 16,
    }),
  );
  // rotateY(-PI/2) maps shape X -> world Z, shape Z -> world -X
  cStandGeo.rotateY(-Math.PI / 2);
  cStandGeo.translate(standWidth / 2, 0, 0);
  const cStandMesh = new THREE.Mesh(cStandGeo, standMetalMat);
  cStandMesh.castShadow = true;
  cStandMesh.receiveShadow = true;
  standGroup.add(cStandMesh);

  // =========================================================================
  // 3. APPLE //c MAIN COMPUTER UNIT (PHOTOS 1, 2, 3 & 5!)
  //    Nestled cleanly inside the cantilevered C-stand, tilted ~7.5° forward!
  // =========================================================================
  const iicGroup = new THREE.Group();
  // Positioned cleanly on top of the C-stand bottom plate, tucked right under the top shelf!
  iicGroup.position.set(0, -3.14, 0.36);
  iicGroup.rotation.x = 0.128; // Authentic ~7.3° ergonomic forward tilt (Photos 1 & 5!)
  root.add(iicGroup);

  const bodyW = 5.15;
  const bodyD = 4.92;
  const upperH = 0.56;

  // --- 3A. Main Upper Snow White Architectural Slab (crisp Frog-Design chamfers) ---
  const topSlabShape = roundedRectShape(bodyW, bodyD, 0.09);
  const topSlabGeo = track(
    new THREE.ExtrudeGeometry(topSlabShape, {
      depth: upperH,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.05,
      bevelSegments: 4,
      curveSegments: 12,
    }),
  );
  // Extrude along Y (upwards) instead of Z
  topSlabGeo.rotateX(Math.PI / 2);
  topSlabGeo.translate(0, upperH / 2, 0);
  const topSlab = new THREE.Mesh(topSlabGeo, snowWhiteMat);
  topSlab.castShadow = true;
  topSlab.receiveShadow = true;
  iicGroup.add(topSlab);

  // Stepped-in lower base belly pan (gives the crisp floating overhang seen in Photos 1 & 5!)
  const lowerBellyShape = roundedRectShape(bodyW - 0.24, bodyD - 0.34, 0.08);
  const lowerBellyGeo = track(
    new THREE.ExtrudeGeometry(lowerBellyShape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 3,
      curveSegments: 10,
    }),
  );
  lowerBellyGeo.rotateX(Math.PI / 2);
  lowerBellyGeo.translate(0, -upperH / 2 + 0.06, -0.08);
  const lowerBelly = new THREE.Mesh(lowerBellyGeo, snowWhiteMat);
  lowerBelly.castShadow = true;
  lowerBelly.receiveShadow = true;
  iicGroup.add(lowerBelly);

  // Subtle horizontal perimeter parting seam running cleanly around the Snow White slab
  const seamFront = new THREE.Mesh(track(new THREE.BoxGeometry(bodyW + 0.105, 0.018, 0.02)), ribGrooveMat);
  seamFront.position.set(0, -0.04, bodyD / 2 + 0.044);
  iicGroup.add(seamFront);

  // Top deck Y surface coordinate
  const deckY = upperH / 2 + 0.055;

  // --- 3B. SIGNATURE 26 FRONT-TO-BACK FROG DESIGN COOLING SLOTS (PHOTOS 1, 2, 3 & 5!!) ---
  // They run ALONG Z (front-to-back) across the rear 54% of the top deck!
  const slotCount = 26;
  const ventStartX = -bodyW / 2 + 0.26;
  const ventEndX = bodyW / 2 - 0.24;
  const ventBackZ = -bodyD / 2 + 0.42;
  const ventFrontZ = -0.06;
  const fullSlotLen = ventFrontZ - ventBackZ;

  for (let i = 0; i < slotCount; i++) {
    const t = i / (slotCount - 1);
    const sx = ventStartX + t * (ventEndX - ventStartX);

    // Right-most 4 slots split cleanly around the floppy drive thumb-latch notch (Photos 1 & 2!)
    if (i >= slotCount - 4) {
      // Short rear segment behind the floppy latch bay
      const rearSegLen = 0.62;
      const rearSeg = new THREE.Mesh(track(new THREE.BoxGeometry(0.036, 0.035, rearSegLen)), darkSlotMat);
      rearSeg.position.set(sx, deckY - 0.008, ventBackZ + rearSegLen / 2 + 0.14);
      iicGroup.add(rearSeg);

      // Short front segment in front of the floppy latch bay
      const frontSegLen = 0.56;
      const frontSeg = new THREE.Mesh(track(new THREE.BoxGeometry(0.036, 0.035, frontSegLen)), darkSlotMat);
      frontSeg.position.set(sx, deckY - 0.008, ventFrontZ - frontSegLen / 2);
      iicGroup.add(frontSeg);
    } else {
      // Full front-to-back vent slot (slightly shortened at far left 3 slots to clear rainbow Apple logo!)
      const extraBack = i < 3 ? 0.34 : 0;
      const len = fullSlotLen - extraBack;
      const slot = new THREE.Mesh(track(new THREE.BoxGeometry(0.036, 0.035, len)), darkSlotMat);
      slot.position.set(sx, deckY - 0.008, ventBackZ + extraBack + len / 2);
      iicGroup.add(slot);
    }
  }

  // --- 3C. TOP-LEFT RAINBOW APPLE LOGO + REAR-RIGHT EMBOSSED "//c" MARK (PHOTOS 1 & 2!) ---
  const deckApple = new THREE.Mesh(track(new THREE.PlaneGeometry(0.24, 0.24)), appleDecalMat);
  deckApple.rotation.x = -Math.PI / 2;
  deckApple.position.set(-bodyW / 2 + 0.44, deckY + 0.008, -bodyD / 2 + 0.44);
  iicGroup.add(deckApple);

  const iicMarkMat = track(
    new THREE.MeshStandardMaterial({
      map: iicLogoTex,
      transparent: true,
      roughness: 0.5,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const iicMark = new THREE.Mesh(track(new THREE.PlaneGeometry(0.32, 0.16)), iicMarkMat);
  iicMark.rotation.x = -Math.PI / 2;
  iicMark.position.set(bodyW / 2 - 0.34, deckY + 0.008, -bodyD / 2 + 0.34);
  iicGroup.add(iicMark);

  // --- 3D. SLANTED CONTROL STRIP ABOVE KEYBOARD: reset · 80/40 · keyboard · disk use · power (PHOTO 3!) ---
  const stripZ = 0.24;
  const stripOverlayMat = track(
    new THREE.MeshStandardMaterial({
      map: controlStripTex,
      transparent: true,
      roughness: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const stripOverlay = new THREE.Mesh(track(new THREE.PlaneGeometry(bodyW - 0.12, 0.46)), stripOverlayMat);
  stripOverlay.rotation.x = -Math.PI / 2;
  stripOverlay.position.set(0, deckY + 0.008, stripZ);
  iicGroup.add(stripOverlay);

  // Physical slanted parallelogram "reset" button on far left
  const resetShape = new THREE.Shape();
  resetShape.moveTo(-0.22, -0.09);
  resetShape.lineTo(0.14, -0.09);
  resetShape.lineTo(0.26, 0.09);
  resetShape.lineTo(-0.1, 0.09);
  resetShape.closePath();
  const resetGeo = track(new THREE.ExtrudeGeometry(resetShape, { depth: 0.025, bevelEnabled: false }));
  resetGeo.rotateX(Math.PI / 2);
  const resetBtn = new THREE.Mesh(resetGeo, snowWhiteMat);
  resetBtn.position.set(-2.14, deckY + 0.015, stripZ + 0.02);
  iicGroup.add(resetBtn);

  // Physical slanted 80/40 & keyboard switches (diagonal "/" bars like Photo 3!)
  const slantedBarGeo = track(new THREE.BoxGeometry(0.055, 0.028, 0.23));
  const sw8040 = new THREE.Mesh(slantedBarGeo, latchGreyMat);
  sw8040.position.set(-1.62, deckY + 0.006, stripZ + 0.02);
  sw8040.rotation.y = 0.56;
  const swKb = new THREE.Mesh(slantedBarGeo, latchGreyMat);
  swKb.position.set(-1.22, deckY + 0.006, stripZ + 0.02);
  swKb.rotation.y = 0.56;
  iicGroup.add(sw8040, swKb);

  // Physical slanted glowing LED slits on right ("disk use" red/amber & "power" green — Photo 3 & 5!)
  const ledSlitGeo = track(new THREE.BoxGeometry(0.052, 0.024, 0.22));
  const diskLedBar = new THREE.Mesh(ledSlitGeo, diskLedMaterial);
  diskLedBar.position.set(1.26, deckY + 0.006, stripZ + 0.02);
  diskLedBar.rotation.y = 0.56;

  const powerLedBar = new THREE.Mesh(ledSlitGeo, powerLedMaterial);
  powerLedBar.position.set(1.76, deckY + 0.006, stripZ + 0.02);
  powerLedBar.rotation.y = 0.56;
  iicGroup.add(diskLedBar, powerLedBar);

  // --- 3E. AUTHENTIC 63-KEY PRINTED-LEGEND APPLE //c KEYBOARD WITH LOWER-LEFT NOTCH (PHOTO 3!) ---
  const kbGroup = new THREE.Group();
  kbGroup.position.set(0, deckY + 0.012, 1.38);
  iicGroup.add(kbGroup);

  // Single unified non-overlapping dark keyboard bed polygon sitting cleanly ABOVE deckY
  // (eliminates all coplanar Z-fighting with topSlab and between overlapping well boxes!)
  const kbBedMat = track(
    new THREE.MeshStandardMaterial({
      color: '#191b19',
      roughness: 0.9,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  // Shape in X-Y plane rotated +PI/2 around X maps shape +Y -> local +Z (front of keyboard)
  const kbBedShape = new THREE.Shape();
  kbBedShape.moveTo(-2.39, -0.92); // back-left
  kbBedShape.lineTo(2.39, -0.92);  // back-right
  kbBedShape.lineTo(2.39, 0.88);   // front-right
  kbBedShape.lineTo(-1.26, 0.88);  // front-left of Open-Apple key
  kbBedShape.lineTo(-1.26, 0.52);  // inner right edge of Snow White notch
  kbBedShape.lineTo(-1.55, 0.52);  // inner left edge of Snow White notch
  kbBedShape.lineTo(-1.55, 0.88);  // right edge of `~ key
  kbBedShape.lineTo(-2.39, 0.88);  // front-left of Caps Lock key
  kbBedShape.closePath();

  const kbBedGeo = track(
    new THREE.ExtrudeGeometry(kbBedShape, {
      depth: 0.012,
      bevelEnabled: false,
    }),
  );
  kbBedGeo.rotateX(Math.PI / 2);
  const kbBedMesh = new THREE.Mesh(kbBedGeo, kbBedMat);
  // Top face of bed sits cleanly at deckY + 0.012 (0.012 above topSlab!), bottom at deckY
  kbBedMesh.position.set(0, 0, 0);
  kbBedMesh.receiveShadow = true;
  kbGroup.add(kbBedMesh);

  interface KeyLayoutItem {
    u: number;
    top?: string;
    main?: string;
    icon?: 'open-apple' | 'solid-apple';
    gapBefore?: number;
  }

  // Exact 1984 US Apple //c 63-key layout from Photo 3!
  const kbRows: KeyLayoutItem[][] = [
    [
      { u: 1.0, main: 'esc' },
      { u: 1.0, top: '!', main: '1' },
      { u: 1.0, top: '@', main: '2' },
      { u: 1.0, top: '#', main: '3' },
      { u: 1.0, top: '$', main: '4' },
      { u: 1.0, top: '%', main: '5' },
      { u: 1.0, top: '^', main: '6' },
      { u: 1.0, top: '&', main: '7' },
      { u: 1.0, top: '*', main: '8' },
      { u: 1.0, top: '(', main: '9' },
      { u: 1.0, top: ')', main: '0' },
      { u: 1.0, top: '_', main: '-' },
      { u: 1.0, top: '+', main: '=' },
      { u: 1.5, main: 'delete' },
    ],
    [
      { u: 1.5, main: 'tab' },
      { u: 1.0, main: 'Q' },
      { u: 1.0, main: 'W' },
      { u: 1.0, main: 'E' },
      { u: 1.0, main: 'R' },
      { u: 1.0, main: 'T' },
      { u: 1.0, main: 'Y' },
      { u: 1.0, main: 'U' },
      { u: 1.0, main: 'I' },
      { u: 1.0, main: 'O' },
      { u: 1.0, main: 'P' },
      { u: 1.0, top: '{', main: '[' },
      { u: 1.0, top: '}', main: ']' },
      { u: 1.0, top: '|', main: '\\' },
    ],
    [
      { u: 1.75, main: 'control' },
      { u: 1.0, main: 'A' },
      { u: 1.0, main: 'S' },
      { u: 1.0, main: 'D' },
      { u: 1.0, main: 'F' },
      { u: 1.0, main: 'G' },
      { u: 1.0, main: 'H' },
      { u: 1.0, main: 'J' },
      { u: 1.0, main: 'K' },
      { u: 1.0, main: 'L' },
      { u: 1.0, top: ':', main: ';' },
      { u: 1.0, top: '"', main: "'" },
      { u: 1.75, main: 'return' },
    ],
    [
      { u: 2.25, main: 'shift' },
      { u: 1.0, main: 'Z' },
      { u: 1.0, main: 'X' },
      { u: 1.0, main: 'C' },
      { u: 1.0, main: 'V' },
      { u: 1.0, main: 'B' },
      { u: 1.0, main: 'N' },
      { u: 1.0, main: 'M' },
      { u: 1.0, top: '<', main: ',' },
      { u: 1.0, top: '>', main: '.' },
      { u: 1.0, top: '?', main: '/' },
      { u: 2.25, main: 'shift' },
    ],
    [
      { u: 1.25, main: 'caps' },
      { u: 1.25, top: '~', main: '`' },
      // Authentic Snow White notch gap between `~ and Open-Apple!
      { u: 1.1, icon: 'open-apple', gapBefore: 0.75 },
      { u: 5.05, main: '' }, // Wide Spacebar
      { u: 1.1, icon: 'solid-apple' },
      { u: 1.0, main: '←' },
      { u: 1.0, main: '→' },
      { u: 1.0, main: '↓' },
      { u: 1.0, main: '↑' },
    ],
  ];

  // Collect all 63 keys for the 8x8 keycap legend atlas (index 63 kept blank for skirts)
  const flatKeys: Array<{ top?: string; main?: string; icon?: 'open-apple' | 'solid-apple' }> = [];
  for (const row of kbRows) {
    for (const k of row) {
      flatKeys.push({ top: k.top, main: k.main, icon: k.icon });
    }
  }
  const atlas = createKeycapAtlasTexture(flatKeys);
  track(atlas.texture);

  const printedKeyMat = track(
    new THREE.MeshPhysicalMaterial({
      map: atlas.texture,
      roughness: 0.46,
      metalness: 0.02,
      clearcoat: 0.05,
      envMapIntensity: 0.72,
    }),
  );

  const unit = 0.324;
  const keyGap = 0.036;
  const rowZPositions = [-0.71, -0.36, -0.01, 0.34, 0.69];

  let keyIdx = 0;
  kbRows.forEach((row, rIdx) => {
    const totalU = row.reduce((acc, k) => acc + k.u + (k.gapBefore ?? 0), 0);
    let cursorX = -(totalU * unit) / 2;
    for (const k of row) {
      if (k.gapBefore) cursorX += k.gapBefore * unit;
      const kw = k.u * unit - keyGap;
      const geo = track(
        createSculptedKeyGeometry(kw, 0.285, 0.145, keyIdx, atlas.cols, atlas.rows),
      );
      const mesh = new THREE.Mesh(geo, printedKeyMat);
      mesh.position.set(cursorX + (k.u * unit) / 2, 0.072, rowZPositions[rIdx]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      kbGroup.add(mesh);
      cursorX += k.u * unit;
      keyIdx++;
    }
  });

  // --- 3F. BUILT-IN 5.25" FLOPPY DRIVE ON RIGHT FLANK WITH GREY THUMB-LATCH (PHOTOS 1, 2 & 5!!) ---
  const floppyGroup = new THREE.Group();
  floppyGroup.position.set(bodyW / 2 + 0.032, 0.06, -0.95);
  iicGroup.add(floppyGroup);

  // Crisp narrow horizontal diskette insertion slot molded right into the Snow White flank
  const floppySlot = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.058, 2.28)), darkSlotMat);
  floppySlot.position.set(0.015, 0.04, 0);
  floppyGroup.add(floppySlot);

  // Recessed dark finger-grip cavity directly below the grey thumb-latch
  const gripRecess = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.26, 0.76)), darkSlotMat);
  gripRecess.position.set(0.005, -0.1, 0);
  floppyGroup.add(gripRecess);

  // Signature recessed top-edge latch bay cut flush into top-right of chassis (Photo 1 & 2!)
  const latchTopWell = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.025, 0.7)), ribGrooveMat);
  latchTopWell.position.set(-0.22, deckY - 0.058, 0);
  floppyGroup.add(latchTopWell);

  // Signature smooth medium-grey L-shaped thumb-latch wrapping over the right top edge (Photo 1, 2, 5!)
  const latchShape = new THREE.Shape();
  latchShape.moveTo(-0.26, 0.28);
  latchShape.lineTo(0.03, 0.28);
  latchShape.quadraticCurveTo(0.09, 0.28, 0.09, 0.21);
  latchShape.lineTo(0.09, -0.12);
  latchShape.quadraticCurveTo(0.09, -0.18, 0.02, -0.18);
  latchShape.lineTo(-0.08, -0.18);
  latchShape.lineTo(-0.08, 0.14);
  latchShape.lineTo(-0.26, 0.14);
  latchShape.closePath();

  const latchGeo = track(
    new THREE.ExtrudeGeometry(latchShape, {
      depth: 0.62,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.018,
      bevelSegments: 3,
    }),
  );
  latchGeo.translate(0, 0, -0.31);
  const latchMesh = new THREE.Mesh(latchGeo, latchGreyMat);
  latchMesh.castShadow = true;
  latchMesh.receiveShadow = true;
  floppyGroup.add(latchMesh);

  // --- 3G. DETAILED REAR PANEL (CARRY HANDLE, REAR VENTS, D-SUB/DIN PORTS, GREEN POWER SWITCH — PHOTO 2!) ---
  const rearGroup = new THREE.Group();
  rearGroup.position.set(0, 0.02, -bodyD / 2 - 0.045);
  iicGroup.add(rearGroup);

  // Folded carry-handle bar centered at the back top (Photos 1 & 2!)
  const handleCenter = new THREE.Mesh(track(new THREE.BoxGeometry(1.74, 0.12, 0.14)), standMetalMat);
  handleCenter.position.set(0, deckY - 0.06, 0.04);
  rearGroup.add(handleCenter);

  // Vertical rear cooling vents on left & right shoulders (Photo 2!)
  const rearVentGeo = track(new THREE.BoxGeometry(0.03, 0.22, 0.04));
  for (let i = 0; i < 10; i++) {
    const vxL = -2.26 + i * 0.09;
    const vL = new THREE.Mesh(rearVentGeo, darkSlotMat);
    vL.position.set(vxL, 0.14, -0.01);
    rearGroup.add(vL);

    const vxR = 1.44 + i * 0.09;
    const vR = new THREE.Mesh(rearVentGeo, darkSlotMat);
    vR.position.set(vxR, 0.14, -0.01);
    rearGroup.add(vR);
  }

  // D-sub ports (video / disk / joystick) & DIN serial ports along rear face
  const dsubGeo = track(new THREE.BoxGeometry(0.38, 0.11, 0.05));
  const dsub1 = new THREE.Mesh(dsubGeo, portMetalMat);
  dsub1.position.set(-0.42, -0.12, -0.01);
  const dsub2 = new THREE.Mesh(dsubGeo, portMetalMat);
  dsub2.position.set(0.42, -0.12, -0.01);
  const dsub3 = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.11, 0.05)), portMetalMat);
  dsub3.position.set(1.62, -0.12, -0.01);
  rearGroup.add(dsub1, dsub2, dsub3);

  const dinGeo = track(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 16));
  dinGeo.rotateX(Math.PI / 2);
  [-1.92, -1.66, 0.0, 2.02].forEach((px) => {
    const din = new THREE.Mesh(dinGeo, darkSlotMat);
    din.position.set(px, -0.12, -0.01);
    rearGroup.add(din);
  });

  // Iconic rear green power rocker switch (Photo 2 far right when viewed from rear = -X)
  const rearPowerSwitch = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.2, 0.06)), rearSwitchGreenMat);
  rearPowerSwitch.position.set(-2.28, -0.1, -0.015);
  rearGroup.add(rearPowerSwitch);

  // =========================================================================
  // 4. STUDIO FLOOR AMBIENT HALO & CONTACT SHADOW PLANE
  // =========================================================================
  const darkShadowTex = track(createContactShadowTexture('dark'));
  const lightShadowTex = track(createContactShadowTexture('light'));
  const shadowPlaneMat = track(
    new THREE.MeshBasicMaterial({
      map: darkShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.94,
    }),
  );
  const shadowPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(11.4, 10.8)), shadowPlaneMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0.05, -3.96, 0.15);
  root.add(shadowPlane);

  return {
    root,
    screenMesh,
    crtBulgeUniform,
    diskLedMaterial,
    powerLedMaterial,
    setDiskActivity: (intensity: number) => {
      diskLedMaterial.emissiveIntensity = 0.35 + intensity * 3.6;
    },
    setPhosphorTint: (mode: 'green' | 'amber') => {
      if (mode === 'green') {
        powerLedMaterial.color.set('#2aff6e');
        powerLedMaterial.emissive.set('#2aff6e');
      } else {
        powerLedMaterial.color.set('#ffaa33');
        powerLedMaterial.emissive.set('#ffaa33');
      }
    },
    setColorScheme: (scheme: ColorScheme) => {
      shadowPlaneMat.map = scheme === 'light' ? lightShadowTex : darkShadowTex;
      shadowPlaneMat.opacity = scheme === 'light' ? 0.88 : 0.94;
      shadowPlaneMat.needsUpdate = true;
    },
    dispose: () => {
      for (const item of disposables) item.dispose();
    },
  };
}
