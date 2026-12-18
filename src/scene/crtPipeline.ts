import * as THREE from 'three';

export type PhosphorMode = 'green' | 'amber';

export interface CRTPipeline {
  screenMaterial: THREE.ShaderMaterial;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  markCanvasDirty: () => void;
  setBustVisible: (visible: boolean) => void;
  setBustTexture: (tex: THREE.Texture) => void;
  setPhosphorMode: (mode: PhosphorMode) => void;
  getPhosphorMode: () => PhosphorMode;
  render: (
    renderer: THREE.WebGLRenderer,
    elapsed: number,
    mouseX: number,
    mouseY: number,
    reducedMotion: boolean,
  ) => void;
  dispose: () => void;
}

const PHOSPHOR_PALETTES = {
  green: {
    core: new THREE.Color('#8cff9e'),
    mid: new THREE.Color('#28df5a'),
    bg: new THREE.Color('#071209'),
  },
  amber: {
    core: new THREE.Color('#ffd37a'),
    mid: new THREE.Color('#ff9d2e'),
    bg: new THREE.Color('#130c04'),
  },
};

// =========================================================================
// 1. MARC'S 3D STIPPLED / BAYER-DITHERED PHOSPHOR BUST SHADER
// =========================================================================
const BUST_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalDir;

  void main() {
    vUv = uv;

    // Smooth analytical 3D head-and-shoulders dome (independent of alpha so silhouette stays 100% spike-free!)
    vec2 headCenter = vec2(0.50, 0.56);
    vec2 dHead = (uv - headCenter) / vec2(0.38, 0.42);
    float r2Head = dot(dHead, dHead);
    float headDome = sqrt(max(0.0, 1.0 - min(r2Head, 1.0))) * 0.34;

    vec2 shoulderCenter = vec2(0.50, 0.08);
    vec2 dShoulder = (uv - shoulderCenter) / vec2(0.62, 0.36);
    float r2Shoulder = dot(dShoulder, dShoulder);
    float shoulderDome = sqrt(max(0.0, 1.0 - min(r2Shoulder, 1.0))) * 0.22;

    float zDisp = max(headDome, shoulderDome);

    vec3 displaced = position;
    displaced.z += zDisp;

    // Smooth surface normal for subtle 3D studio key + rim shading as the bust sways
    vec2 grad = (uv - headCenter) * vec2(2.1, 1.8);
    vec3 localNormal = normalize(vec3(grad.x, grad.y, 1.65));
    vNormalDir = normalize(normalMatrix * localNormal);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }
`;

const BUST_FRAG = /* glsl */ `
  uniform sampler2D uPortrait;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormalDir;

  // Classic 4x4 Bayer ordered dithering matrix for crisp retro CRT stippling (edh.dev homage!)
  float bayer4(vec2 p) {
    int x = int(mod(p.x, 4.0));
    int y = int(mod(p.y, 4.0));
    int idx = y * 4 + x;
    if (idx == 0) return 0.0 / 16.0;
    if (idx == 1) return 8.0 / 16.0;
    if (idx == 2) return 2.0 / 16.0;
    if (idx == 3) return 10.0 / 16.0;
    if (idx == 4) return 12.0 / 16.0;
    if (idx == 5) return 4.0 / 16.0;
    if (idx == 6) return 14.0 / 16.0;
    if (idx == 7) return 6.0 / 16.0;
    if (idx == 8) return 3.0 / 16.0;
    if (idx == 9) return 11.0 / 16.0;
    if (idx == 10) return 1.0 / 16.0;
    if (idx == 11) return 9.0 / 16.0;
    if (idx == 12) return 15.0 / 16.0;
    if (idx == 13) return 7.0 / 16.0;
    if (idx == 14) return 13.0 / 16.0;
    return 5.0 / 16.0;
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec4 tex = texture2D(uPortrait, vUv);
    if (tex.a < 0.08 || uOpacity < 0.01) discard;

    // Balanced portrait tone curve: keeps eyes, brows, hair & smile crisply defined without clipping highlights!
    float rawLum = dot(tex.rgb, vec3(0.30, 0.58, 0.12));
    // Gentle S-curve preserving dark facial features (eyes/brows/smile) and crisp stippled highlights
    float balanced = clamp(pow(max(rawLum, 0.001), 0.96) * 0.92 + 0.04, 0.0, 1.0);
    balanced = smoothstep(0.04, 0.95, balanced) * 0.88 + balanced * 0.12;

    // 3D studio key + gentle rim lighting reacting dynamically to head rotation
    vec3 lightDir = normalize(vec3(-0.22, 0.34, 0.91));
    float ndl = max(dot(normalize(vNormalDir), lightDir), 0.0);
    float rim = pow(1.0 - max(dot(normalize(vNormalDir), vec3(0.0, 0.0, 1.0)), 0.0), 2.5);

    float lit = clamp(balanced * (0.68 + 0.34 * ndl) + rim * 0.12, 0.0, 0.96);
    float edgeMask = smoothstep(0.08, 0.65, tex.a);
    float signal = lit * edgeMask;

    // Crisp 184x184 phosphor stipple matrix preserving warm portrait recognition
    vec2 cell = floor(vUv * 184.0);
    float bayer = bayer4(cell);
    float organic = hash12(cell + 17.3) * 0.28;
    float threshold = mix(bayer, organic, 0.34);

    float dotHit = step(threshold, signal * 0.96);
    float stipple = mix(signal * 0.28, 0.95, dotHit) * edgeMask;

    float outIntensity = clamp(stipple * 0.98, 0.0, 0.96) * uOpacity;
    gl_FragColor = vec4(vec3(outIntensity), edgeMask * uOpacity);
  }
`;

// =========================================================================
// 2. PHOSPHOR PERSISTENCE / LAG SHADER (exact edh.dev CRT phosphor trail!)
// =========================================================================
const LAG_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const LAG_FRAG = /* glsl */ `
  uniform sampler2D uCurrent;
  uniform sampler2D uPrevious;
  uniform float uDecay;
  varying vec2 vUv;

  void main() {
    vec4 curr = texture2D(uCurrent, vUv);
    vec4 prev = texture2D(uPrevious, vUv);
    // Fast rise on new phosphor illumination, authentic CRT phosphor tail on decay
    float trail = max(curr.r, prev.r * uDecay);
    float blended = mix(curr.r, trail, 0.72);
    gl_FragColor = vec4(vec3(blended), 1.0);
  }
`;

// =========================================================================
// 3. FINAL APPLE MONITOR //c CRT SCREEN SHADER (Bulge + Scanlines + Bloom!)
// =========================================================================
const CRT_SCREEN_VERT = /* glsl */ `
  attribute float aDome;
  uniform float uBulge;
  varying vec2 vUv;
  varying vec3 vViewPos;
  varying vec3 vNormalView;

  void main() {
    vUv = uv;
    vec3 pos = position;
    pos.z += aDome * uBulge;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CRT_SCREEN_FRAG = /* glsl */ `
  uniform sampler2D uScreenTex;
  uniform float uTime;
  uniform float uReducedMotion;
  uniform vec3 uPhosphorCore;
  uniform vec3 uPhosphorMid;
  uniform vec3 uTubeBg;

  varying vec2 vUv;
  varying vec3 vViewPos;
  varying vec3 vNormalView;

  float rand(vec2 co) {
    return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
  }

  // Subtle CRT barrel warp
  vec2 crtCurve(vec2 uv) {
    vec2 centered = uv * 2.0 - 1.0;
    vec2 offset = centered.yx * 0.19;
    centered = centered + centered * offset * offset;
    return centered * 0.5 + 0.5;
  }

  // Harmonic CRT scanline wave inspired by edh.dev (1st, 3rd, 5th harmonics)
  float scanlineWave(float y) {
    float p = y * 288.0 * 3.14159265;
    return 0.5 + 0.5 * (sin(p) + 0.33 * sin(3.0 * p) + 0.2 * sin(5.0 * p)) * 0.78;
  }

  void main() {
    vec2 uv = crtCurve(vUv);

    // Rounded glass bezel vignette mask
    vec2 edge = abs(uv * 2.0 - 1.0);
    float corner = length(max(edge - vec2(0.86, 0.84), 0.0));
    float bezelMask = 1.0 - smoothstep(0.11, 0.175, corner);
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
      gl_FragColor = vec4(0.025, 0.028, 0.025, 1.0);
      return;
    }

    // Center phosphor intensity
    float center = texture2D(uScreenTex, uv).r;

    // 9-tap soft phosphor halo / bloom directly on CRT glass
    vec2 px = vec2(0.0038, 0.005);
    float halo = 0.0;
    halo += texture2D(uScreenTex, uv + vec2(-px.x, -px.y)).r * 0.08;
    halo += texture2D(uScreenTex, uv + vec2( 0.0,  -px.y)).r * 0.14;
    halo += texture2D(uScreenTex, uv + vec2( px.x, -px.y)).r * 0.08;
    halo += texture2D(uScreenTex, uv + vec2(-px.x,  0.0 )).r * 0.14;
    halo += center * 0.12;
    halo += texture2D(uScreenTex, uv + vec2( px.x,  0.0 )).r * 0.14;
    halo += texture2D(uScreenTex, uv + vec2(-px.x,  px.y)).r * 0.08;
    halo += texture2D(uScreenTex, uv + vec2( 0.0,   px.y)).r * 0.14;
    halo += texture2D(uScreenTex, uv + vec2( px.x,  px.y)).r * 0.08;

    // Wider subtle phosphor scatter glow
    vec2 pxWide = px * 2.6;
    float wideBloom = (
      texture2D(uScreenTex, uv + vec2(-pxWide.x, 0.0)).r +
      texture2D(uScreenTex, uv + vec2( pxWide.x, 0.0)).r +
      texture2D(uScreenTex, uv + vec2(0.0, -pxWide.y)).r +
      texture2D(uScreenTex, uv + vec2(0.0,  pxWide.y)).r
    ) * 0.25;

    float intensity = clamp(center * 1.05 + halo * 0.34 + wideBloom * 0.18, 0.0, 1.35);

    // CRT scanline modulation
    float scan = mix(0.84, 1.04, scanlineWave(uv.y));
    intensity *= scan;

    // Gentle moving vertical CRT refresh sweep bar (disabled under prefers-reduced-motion)
    float sweepPos = fract(1.0 - uTime * 0.16);
    float sweepBand = smoothstep(0.18, 0.0, abs(uv.y - sweepPos)) * (1.0 - uReducedMotion);
    float sweepGlow = sweepBand * 0.065;

    // Subtle phosphor grain (static seed if reduced motion)
    float noiseSeed = mix(floor(uTime * 18.0), 1.0, uReducedMotion);
    float grain = (rand(uv * (180.0 + noiseSeed * 0.37)) - 0.5) * 0.075;

    // Map monochrome signal into rich multi-stop CRT phosphor color
    vec3 color = mix(uTubeBg, uPhosphorMid, smoothstep(0.02, 0.65, intensity));
    color = mix(color, uPhosphorCore, smoothstep(0.58, 1.18, intensity));
    color += uPhosphorMid * (sweepGlow + wideBloom * 0.12);
    color += uPhosphorMid * grain * (0.28 + intensity * 0.4);

    // Subtle glass curvature vignette + diagonal studio screen glare
    float vignette = 1.0 - dot(edge * 0.56, edge * 0.56);
    color *= clamp(vignette + 0.24, 0.52, 1.05);

    // Soft glass specular reflection (like edh.dev's top-right curved glass reflection)
    float diagGlare = smoothstep(0.38, 1.28, uv.x * 0.72 + uv.y * 0.72) * 0.095;
    float fresnel = pow(1.0 - max(dot(normalize(vNormalView), normalize(vViewPos)), 0.0), 2.8) * 0.13;
    color += vec3(1.0, 0.96, 0.90) * (diagGlare + fresnel);

    // Crisp outer dark CRT bezel edge
    color = mix(vec3(0.03, 0.035, 0.03), color, bezelMask);

    gl_FragColor = vec4(color, 1.0);
  }
`;

export function createCRTPipeline(
  initialBustTexture: THREE.Texture,
  initialMode: PhosphorMode = 'green',
): CRTPipeline {
  const rtWidth = 1024;
  const rtHeight = 768;

  // Dynamic 2D canvas for crisp terminal & hero typography
  const canvas = document.createElement('canvas');
  canvas.width = rtWidth;
  canvas.height = rtHeight;
  const ctx = canvas.getContext('2d')!;

  const canvasTexture = new THREE.CanvasTexture(canvas);
  canvasTexture.minFilter = THREE.LinearFilter;
  canvasTexture.magFilter = THREE.LinearFilter;
  canvasTexture.generateMipmaps = false;

  // Virtual CRT internal 3D scene (holds the text plane + Marc's rotating 3D stippled bust!)
  const crtScene = new THREE.Scene();
  crtScene.background = new THREE.Color(0x000000);

  const crtCamera = new THREE.PerspectiveCamera(34, rtWidth / rtHeight, 0.1, 20);
  crtCamera.position.set(0, 0, 3.2);

  // Full-frame typography plane at z = 0
  const planeHeight = 2 * Math.tan(THREE.MathUtils.degToRad(crtCamera.fov * 0.5)) * crtCamera.position.z;
  const planeWidth = planeHeight * crtCamera.aspect;

  const textGeo = new THREE.PlaneGeometry(planeWidth, planeHeight);
  const textMat = new THREE.MeshBasicMaterial({
    map: canvasTexture,
    transparent: false,
  });
  const textPlane = new THREE.Mesh(textGeo, textMat);
  crtScene.add(textPlane);

  // Marc's 3D stippled phosphor bust sitting in front of the right half of the screen
  const bustGeo = new THREE.PlaneGeometry(1.16, 1.16, 72, 72);
  const bustMat = new THREE.ShaderMaterial({
    vertexShader: BUST_VERT,
    fragmentShader: BUST_FRAG,
    transparent: true,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPortrait: { value: initialBustTexture },
      uTime: { value: 0 },
      uOpacity: { value: 1 },
    },
  });
  const bustMesh = new THREE.Mesh(bustGeo, bustMat);
  bustMesh.position.set(0.68, 0.24, 0.12);
  crtScene.add(bustMesh);

  // Render targets for raw CRT scene + phosphor persistence ping-pong
  const rtOptions: THREE.RenderTargetOptions = {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
  };
  const rawTarget = new THREE.WebGLRenderTarget(rtWidth, rtHeight, rtOptions);
  let lagRead = new THREE.WebGLRenderTarget(rtWidth, rtHeight, { ...rtOptions, depthBuffer: false });
  let lagWrite = new THREE.WebGLRenderTarget(rtWidth, rtHeight, { ...rtOptions, depthBuffer: false });

  // Fullscreen quad scene for the phosphor lag blend pass
  const lagScene = new THREE.Scene();
  const lagCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const lagGeo = new THREE.PlaneGeometry(2, 2);
  const lagMat = new THREE.ShaderMaterial({
    vertexShader: LAG_VERT,
    fragmentShader: LAG_FRAG,
    uniforms: {
      uCurrent: { value: rawTarget.texture },
      uPrevious: { value: lagRead.texture },
      uDecay: { value: 0.78 },
    },
  });
  lagScene.add(new THREE.Mesh(lagGeo, lagMat));

  // Final CRT surface material placed onto the 3D Apple Monitor IIc screen
  let currentMode: PhosphorMode = initialMode;
  const targetCore = PHOSPHOR_PALETTES[initialMode].core.clone();
  const targetMid = PHOSPHOR_PALETTES[initialMode].mid.clone();
  const targetBg = PHOSPHOR_PALETTES[initialMode].bg.clone();

  const screenMaterial = new THREE.ShaderMaterial({
    vertexShader: CRT_SCREEN_VERT,
    fragmentShader: CRT_SCREEN_FRAG,
    uniforms: {
      uScreenTex: { value: lagRead.texture },
      uTime: { value: 0 },
      uBulge: { value: 0.55 },
      uReducedMotion: { value: 0 },
      uPhosphorCore: { value: PHOSPHOR_PALETTES[initialMode].core.clone() },
      uPhosphorMid: { value: PHOSPHOR_PALETTES[initialMode].mid.clone() },
      uTubeBg: { value: PHOSPHOR_PALETTES[initialMode].bg.clone() },
    },
  });

  let bustTargetOpacity = 1;
  let bustCurrentOpacity = 1;

  return {
    screenMaterial,
    canvas,
    ctx,
    markCanvasDirty: () => {
      canvasTexture.needsUpdate = true;
    },
    setBustVisible: (visible: boolean) => {
      bustTargetOpacity = visible ? 1 : 0;
    },
    setBustTexture: (tex: THREE.Texture) => {
      bustMat.uniforms.uPortrait.value = tex;
    },
    setPhosphorMode: (mode: PhosphorMode) => {
      currentMode = mode;
      targetCore.copy(PHOSPHOR_PALETTES[mode].core);
      targetMid.copy(PHOSPHOR_PALETTES[mode].mid);
      targetBg.copy(PHOSPHOR_PALETTES[mode].bg);
    },
    getPhosphorMode: () => currentMode,
    render: (renderer, elapsed, mouseX, mouseY, reducedMotion) => {
      // Smoothly transition phosphor colors between Apple IIc Green and Amber (instant when paused/reduced)
      const phosphorBlend = reducedMotion ? 1.0 : 0.12;
      (screenMaterial.uniforms.uPhosphorCore.value as THREE.Color).lerp(targetCore, phosphorBlend);
      (screenMaterial.uniforms.uPhosphorMid.value as THREE.Color).lerp(targetMid, phosphorBlend);
      (screenMaterial.uniforms.uTubeBg.value as THREE.Color).lerp(targetBg, phosphorBlend);

      // Smooth fade for Marc's 3D bust when switching between Home and full-screen Terminal
      bustCurrentOpacity += (bustTargetOpacity - bustCurrentOpacity) * 0.14;
      bustMat.uniforms.uOpacity.value = bustCurrentOpacity;
      bustMat.uniforms.uTime.value = elapsed;

      if (reducedMotion) {
        bustMesh.rotation.y = 0.04;
        bustMesh.rotation.x = 0.02;
        bustMesh.position.y = 0.24;
      } else {
        // Gentle lifelike rotation + mouse-responsive gaze parallax!
        bustMesh.rotation.y = Math.sin(elapsed * 0.65) * 0.22 + mouseX * 0.2;
        bustMesh.rotation.x = Math.sin(elapsed * 0.42) * 0.045 - mouseY * 0.08;
        bustMesh.position.y = 0.24 + Math.sin(elapsed * 0.9) * 0.015;
      }

      // Pass 1: Render virtual CRT screen (text + Marc's 3D stippled bust)
      const prevRT = renderer.getRenderTarget();
      renderer.setRenderTarget(rawTarget);
      renderer.clear();
      renderer.render(crtScene, crtCamera);

      // Pass 2: Phosphor persistence blend (ping-pong)
      lagMat.uniforms.uCurrent.value = rawTarget.texture;
      lagMat.uniforms.uPrevious.value = lagRead.texture;
      lagMat.uniforms.uDecay.value = reducedMotion ? 0.0 : 0.76;

      renderer.setRenderTarget(lagWrite);
      renderer.render(lagScene, lagCamera);
      renderer.setRenderTarget(prevRT);

      // Swap ping-pong buffers
      const tmp = lagRead;
      lagRead = lagWrite;
      lagWrite = tmp;

      screenMaterial.uniforms.uScreenTex.value = lagRead.texture;
      screenMaterial.uniforms.uTime.value = elapsed;
      screenMaterial.uniforms.uReducedMotion.value = reducedMotion ? 1.0 : 0.0;
    },
    dispose: () => {
      canvasTexture.dispose();
      textGeo.dispose();
      textMat.dispose();
      bustGeo.dispose();
      bustMat.dispose();
      lagGeo.dispose();
      lagMat.dispose();
      screenMaterial.dispose();
      rawTarget.dispose();
      lagRead.dispose();
      lagWrite.dispose();
    },
  };
}
