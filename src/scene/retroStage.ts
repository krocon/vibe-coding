import * as THREE from 'three';
import {
  buildAppleIIcModel,
  createStudioEnvironment,
  type AppleIIcRig,
  type ColorScheme,
} from './appleIIcModel';
import { createCRTPipeline, type CRTPipeline, type PhosphorMode } from './crtPipeline';
import { AppleIIcTerminal, type ThemePreference } from '../terminal/terminalEngine';

export interface RetroStageOptions {
  canvas: HTMLCanvasElement;
  textarea: HTMLTextAreaElement;
  initialColorScheme?: ColorScheme;
  onLoadProgress: (loaded: number, total: number, label: string) => void;
  onLoadComplete: () => void;
  onOpenApp: (slug: string) => void;
  onPhosphorUpdate: (mode: PhosphorMode) => void;
  onThemeChange?: (mode: ThemePreference) => void;
}

export interface RetroStageController {
  togglePhosphor: () => PhosphorMode;
  setColorScheme: (scheme: ColorScheme) => void;
  cycleFace: () => number;
  setPaused: (paused: boolean) => void;
  isPaused: () => boolean;
  focusTerminal: () => void;
  runCommand: (cmd: string) => void;
  dispose: () => void;
}

const BUST_URLS = [
  './images/marc/bust-1.webp',
  './images/marc/bust-2.webp',
  './images/marc/bust-3.webp',
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export async function initRetroStage(opts: RetroStageOptions): Promise<RetroStageController> {
  const { canvas, textarea } = opts;

  const totalSteps = BUST_URLS.length + 2; // 3 bust portraits + fonts + 3D Apple //c build
  let completed = 0;
  const report = (label: string) => {
    completed++;
    opts.onLoadProgress(completed, totalSteps, label);
  };

  // Load fonts before first CRT draw so Press Start 2P / Silkscreen / IBM Plex Mono render crisply
  await document.fonts.ready;
  report('Retro-Schriften geladen');

  // Load Marc's 3 portrait bust cutouts
  const texLoader = new THREE.TextureLoader();
  const bustTextures: THREE.Texture[] = [];
  for (let i = 0; i < BUST_URLS.length; i++) {
    const url = BUST_URLS[i];
    const tex = await new Promise<THREE.Texture>((resolve, reject) => {
      texLoader.load(
        url,
        (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          t.minFilter = THREE.LinearFilter;
          t.magFilter = THREE.LinearFilter;
          resolve(t);
        },
        undefined,
        reject,
      );
    });
    bustTextures.push(tex);
    report(`Portrait-Bueste ${i + 1}/${BUST_URLS.length} geladen`);
  }

  // Create Three.js WebGLRenderer with transparent clear so CSS rgb(17, 17, 20) matches seamlessly
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: true,
  });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = null;
  const envTex = createStudioEnvironment(renderer);
  scene.environment = envTex;

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 60);
  camera.position.set(0, 0, 3.6);

  // Sculptural dark-studio three-point lighting + subtle CRT phosphor bounce onto the Apple //c keyboard!
  const hemiLight = new THREE.HemisphereLight('#f2f8f3', '#16281c', 0.95);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#fffdf8', 1.78);
  keyLight.position.set(5.2, 9.4, 6.6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 26;
  keyLight.shadow.camera.left = -6.5;
  keyLight.shadow.camera.right = 6.5;
  keyLight.shadow.camera.top = 6.5;
  keyLight.shadow.camera.bottom = -6.5;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.025;
  keyLight.shadow.radius = 3.2;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#d6e5d9', 0.68);
  fillLight.position.set(-7.0, 4.2, 5.0);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight('#e4ffea', 0.78);
  rimLight.position.set(1.2, 6.0, -7.8);
  scene.add(rimLight);

  // Subtle CRT phosphor spill illuminating the Apple //c top vents & keys beneath the monitor
  const crtSpillLight = new THREE.PointLight('#4dff73', 0.75, 9.0, 1.9);
  crtSpillLight.position.set(0, -0.35, 2.35);
  scene.add(crtSpillLight);

  // Build CRT shader pipeline & 3D Apple IIc rig
  let currentFaceIdx = 0;
  const crtPipeline: CRTPipeline = createCRTPipeline(bustTextures[0]);
  const appleRig: AppleIIcRig = buildAppleIIcModel(crtPipeline.screenMaterial);
  scene.add(appleRig.root);
  report('Apple //c 3D-Modell aufgebaut');

  const applyStageLighting = (scheme: ColorScheme) => {
    appleRig.setColorScheme(scheme);
    if (scheme === 'light') {
      hemiLight.color.set('#f5f7f5');
      hemiLight.groundColor.set('#9ba49d');
      hemiLight.intensity = 0.86;
      keyLight.intensity = 1.62;
      fillLight.color.set('#d2dcd5');
      fillLight.intensity = 0.56;
      rimLight.color.set('#dce5de');
      rimLight.intensity = 0.42;
      crtSpillLight.intensity = 0.4;
      renderer.toneMappingExposure = 0.97;
    } else {
      hemiLight.color.set('#f2f8f3');
      hemiLight.groundColor.set('#16281c');
      hemiLight.intensity = 0.95;
      keyLight.intensity = 1.78;
      fillLight.color.set('#d6e5d9');
      fillLight.intensity = 0.68;
      rimLight.color.set('#e4ffea');
      rimLight.intensity = 0.78;
      crtSpillLight.intensity = 0.75;
      renderer.toneMappingExposure = 1.06;
    }
  };
  applyStageLighting(opts.initialColorScheme ?? 'dark');

  // Interactive Apple IIc terminal controller
  let diskActivity = 0;
  let canvasDirty = true;

  const terminal = new AppleIIcTerminal({
    onModeChange: (isHome) => {
      crtPipeline.setBustVisible(isHome);
    },
    onPhosphorChange: (mode) => {
      crtPipeline.setPhosphorMode(mode);
      appleRig.setPhosphorTint(mode);
      crtSpillLight.color.set(mode === 'green' ? '#4dff73' : '#ffaa38');
      opts.onPhosphorUpdate(mode);
    },
    onThemeChange: (mode) => {
      opts.onThemeChange?.(mode);
    },
    onCycleFace: () => {
      currentFaceIdx = (currentFaceIdx + 1) % bustTextures.length;
      crtPipeline.setBustTexture(bustTextures[currentFaceIdx]);
      return currentFaceIdx;
    },
    onOpenApp: (slug) => {
      opts.onOpenApp(slug);
    },
    onDiskActivity: () => {
      diskActivity = 1.0;
    },
    onDirty: () => {
      canvasDirty = true;
    },
  });

  // Initial terminal draw
  terminal.draw(crtPipeline.ctx, 0, false);
  crtPipeline.markCanvasDirty();

  // Pointer drag / orbit parallax state (exact edh.dev feel!)
  let isDragging = false;
  let pointerStartX = 0;
  let pointerStartY = 0;
  let dragStartTargetX = 0;
  let dragStartTargetY = 0;
  let dragMoved = false;

  const targetParallax = { x: 0, y: 0 };
  const smoothParallax = { x: 0, y: 0 };

  const onPointerDown = (e: PointerEvent) => {
    isDragging = true;
    dragMoved = false;
    pointerStartX = e.clientX;
    pointerStartY = e.clientY;
    dragStartTargetX = targetParallax.x;
    dragStartTargetY = targetParallax.y;
    canvas.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (isDragging) {
      const dx = e.clientX - pointerStartX;
      const dy = e.clientY - pointerStartY;
      if (Math.hypot(dx, dy) > 5) dragMoved = true;
      targetParallax.x = clamp(dragStartTargetX - (dx / window.innerWidth) * 2.2, -1, 1);
      targetParallax.y = clamp(dragStartTargetY + (dy / window.innerHeight) * 2.2, -1, 1);
    } else {
      // Gentle hover gaze on desktop even before dragging
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -((e.clientY / window.innerHeight) * 2 - 1);
      targetParallax.x = clamp(nx * 0.22, -1, 1);
      targetParallax.y = clamp(ny * 0.18, -1, 1);
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (isDragging) {
      isDragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if capture already released
      }
      // Simple click on hero CRT focuses the interactive Apple IIc terminal!
      if (!dragMoved && window.scrollY < window.innerHeight * 1.1) {
        textarea.focus({ preventScroll: true });
      }
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp);

  // Keyboard bindings for hidden textarea + global hero typing capture (just like edh.dev!)
  const onTextareaInput = () => {
    terminal.handleInputValue(textarea.value);
  };
  const onTextareaKeyDown = (e: KeyboardEvent) => {
    terminal.handleKeyDown(e, textarea);
  };
  textarea.addEventListener('input', onTextareaInput);
  textarea.addEventListener('keydown', onTextareaKeyDown);

  const onGlobalKeyDown = (e: KeyboardEvent) => {
    if (window.scrollY > window.innerHeight * 1.05) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.closest('dialog'))) {
      return;
    }
    if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter') {
      textarea.focus({ preventScroll: true });
    }
  };
  window.addEventListener('keydown', onGlobalKeyDown);

  // Reduced motion preference + explicit WCAG 2.2.2 user pause control
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let prefersReduced = reducedMotionQuery.matches;
  let userPaused = false;
  let rafId: number | null = null;
  let disposed = false;
  let lastCanvasOpacity = 1;
  let elapsed = 0;
  let lastFrameTime = performance.now();

  const onReducedMotionChange = (e: MediaQueryListEvent) => {
    prefersReduced = e.matches;
    canvasDirty = true;
    renderSingleFrame(performance.now());
  };
  reducedMotionQuery.addEventListener('change', onReducedMotionChange);

  // Compute exact analytical camera Z distances so both Desktop (16:10) and Mobile Portrait (9:19.5)
  // frame the full Monitor //c CRT at 0vh and the entire 3/4 Apple //c computer at 1vh with zero cropping!
  const getResponsiveDistances = (): { closeZ: number; farZ: number } => {
    const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    const halfFovTan = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    const horizFactor = 2 * halfFovTan * aspect;
    // Ensure at least 3.72 world units wide fit at 0vh (full CRT + bezel) and 7.75 units at 1vh (full 3/4 Apple //c)
    const closeZ = Math.max(3.22, 3.72 / horizFactor);
    const farZ = Math.max(10.6, 7.75 / horizFactor);
    return { closeZ, farZ };
  };

  // Scroll choreography update (called on scroll & each visible frame)
  const applyScrollChoreography = () => {
    const vh = Math.max(window.innerHeight, 1);
    const fn = window.scrollY / vh; // scroll progress in viewport heights
    const y = clamp(fn, 0, 1);
    const smoothY = y * y * (3 - 2 * y); // smoothstep for silky camera pullback

    // Toggle top navigation reveal once user scrolls past 10px (exact edh.dev trigger!)
    document.documentElement.dataset.scroll = window.scrollY > 10 ? 'true' : 'false';

    // 1. CRT glass dome bulge relaxes smoothly from 0vh -> 0.14vh
    const bulgeT = clamp(fn / 0.14, 0, 1);
    appleRig.crtBulgeUniform.value = lerp(0.55, 0.14, bulgeT);

    // 2. Camera Z pullback from CRT close-up (0vh) -> full 3/4 Apple //c studio view (1vh)
    const { closeZ, farZ } = getResponsiveDistances();
    const camZ = lerp(closeZ, farZ, smoothY);

    // 3. Smooth damped parallax orbit (subtle near CRT, wide 3D inspection when pulled back!)
    const parallaxXRange = lerp(0.18, 5.2, smoothY);
    const parallaxYRange = lerp(0.14, 2.1, smoothY);
    smoothParallax.x = smoothParallax.x * 0.9 + targetParallax.x * 0.1;
    smoothParallax.y = smoothParallax.y * 0.9 + targetParallax.y * 0.1;

    camera.position.set(
      smoothParallax.x * parallaxXRange,
      smoothParallax.y * parallaxYRange + lerp(0.0, 1.38, smoothY),
      camZ,
    );
    camera.lookAt(0, lerp(0, -0.52, smoothY), 0);

    // 4. Apple //c group shifts & rotates into iconic 3/4 view showing right-side floppy latch,
    //    Monitor //c ribbed rear cube, cantilevered C-stand & printed 63-key keyboard!
    const isPortrait = window.innerWidth < window.innerHeight;
    appleRig.root.position.set(
      lerp(0, isPortrait ? 0.34 : -0.32, smoothY),
      lerp(0, 1.24, smoothY),
      lerp(0, -0.35, smoothY),
    );
    appleRig.root.rotation.set(
      lerp(0, 0.03, smoothY),
      lerp(0, -0.21 * Math.PI, smoothY),
      0,
    );

    // 5. WebGL canvas smoothly fades out from 1.15vh -> 1.93vh while transparent <main> glides over it
    const fadeT = clamp((fn - 1.15) / 0.78, 0, 1);
    const opacity = Math.pow(1 - fadeT, 1.35);
    if (Math.abs(opacity - lastCanvasOpacity) > 0.002) {
      lastCanvasOpacity = opacity;
      canvas.style.opacity = opacity.toFixed(3);
      canvas.style.pointerEvents = opacity > 0.05 ? 'auto' : 'none';
      canvas.style.visibility = opacity <= 0.003 ? 'hidden' : 'visible';
    }
    return opacity;
  };

  const renderSingleFrame = (now: number) => {
    const dt = Math.min((now - lastFrameTime) / 1000, 0.1);
    lastFrameTime = now;

    const effectiveReduced = prefersReduced || userPaused;
    if (!effectiveReduced) {
      elapsed += dt;
    }

    // Decay floppy DISK USE LED pulse
    if (diskActivity > 0.01) {
      diskActivity = Math.max(0, diskActivity - dt * 2.4);
      appleRig.setDiskActivity(diskActivity);
    }

    const opacity = applyScrollChoreography();
    if (opacity <= 0.003) return;

    // Redraw 2D terminal canvas when dirty or cursor blinks
    const blinkChanged = terminal.draw(crtPipeline.ctx, elapsed, effectiveReduced);
    if (canvasDirty || blinkChanged) {
      crtPipeline.markCanvasDirty();
      canvasDirty = false;
    }

    // Render CRT multi-pass pipeline + main 3D Apple //c scene
    crtPipeline.render(renderer, elapsed, smoothParallax.x, smoothParallax.y, effectiveReduced);
    renderer.render(scene, camera);
  };

  const isStageActive = (): boolean => {
    if (disposed || document.hidden) return false;
    const vh = Math.max(window.innerHeight, 1);
    const fn = window.scrollY / vh;
    return fn < 1.82;
  };

  const loop = (now: number) => {
    if (!isStageActive()) {
      rafId = null;
      return;
    }
    renderSingleFrame(now);
    rafId = requestAnimationFrame(loop);
  };

  const ensureLoopRunning = () => {
    if (rafId === null && isStageActive()) {
      lastFrameTime = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  };

  const onScroll = () => {
    applyScrollChoreography();
    ensureLoopRunning();
  };

  const onResize = () => {
    camera.aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderSingleFrame(performance.now());
  };

  const onVisibilityChange = () => {
    if (!document.hidden) {
      ensureLoopRunning();
    }
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);

  // Render first frame before dismissing loader so there is zero white/black flash!
  renderSingleFrame(performance.now());
  ensureLoopRunning();
  opts.onLoadComplete();

  return {
    togglePhosphor: () => {
      const next: PhosphorMode = crtPipeline.getPhosphorMode() === 'green' ? 'amber' : 'green';
      crtPipeline.setPhosphorMode(next);
      appleRig.setPhosphorTint(next);
      crtSpillLight.color.set(next === 'green' ? '#4dff73' : '#ffaa38');
      opts.onPhosphorUpdate(next);
      renderSingleFrame(performance.now());
      return next;
    },
    setColorScheme: (scheme: ColorScheme) => {
      applyStageLighting(scheme);
      renderSingleFrame(performance.now());
    },
    cycleFace: () => {
      currentFaceIdx = (currentFaceIdx + 1) % bustTextures.length;
      crtPipeline.setBustTexture(bustTextures[currentFaceIdx]);
      renderSingleFrame(performance.now());
      return currentFaceIdx;
    },
    setPaused: (paused: boolean) => {
      userPaused = paused;
      canvasDirty = true;
      renderSingleFrame(performance.now());
    },
    isPaused: () => userPaused,
    focusTerminal: () => {
      textarea.focus({ preventScroll: true });
    },
    runCommand: (cmd: string) => {
      terminal.runProgrammaticCommand(cmd);
      renderSingleFrame(performance.now());
    },
    dispose: () => {
      disposed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onGlobalKeyDown);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      reducedMotionQuery.removeEventListener('change', onReducedMotionChange);
      textarea.removeEventListener('input', onTextareaInput);
      textarea.removeEventListener('keydown', onTextareaKeyDown);
      crtPipeline.dispose();
      appleRig.dispose();
      envTex.dispose();
      bustTextures.forEach((t) => t.dispose());
      renderer.dispose();
    },
  };
}
