import '@fontsource/press-start-2p/400.css';
import '@fontsource/silkscreen/400.css';
import '@fontsource/silkscreen/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/ibm-plex-mono/700.css';
import './styles/main.css';

import { VIBE_APPS, type AppCategory, type VibeApp } from './data/apps';
import type { ColorScheme } from './scene/appleIIcModel';
import type { PhosphorMode } from './scene/crtPipeline';
import { initRetroStage, type RetroStageController } from './scene/retroStage';
import type { ThemePreference } from './terminal/terminalEngine';

const COLOR_SCHEME_STORAGE_KEY = 'color-scheme';
const THEME_BG_COLORS: Record<PhosphorMode, Record<ColorScheme, string>> = {
  green: { light: '#f6d4b1', dark: '#0b0e14' },
  amber: { light: '#f6d4b1', dark: '#0c0a08' },
};

let stageController: RetroStageController | null = null;
let currentFilter: 'all' | 'video' | AppCategory = 'all';
let currentPhosphor: PhosphorMode = 'green';
let lastSyncedScheme: ColorScheme | null = null;
let memorySchemeOverride: ColorScheme | null = null;

function defaultPhosphorForScheme(scheme: ColorScheme): PhosphorMode {
  return scheme === 'light' ? 'amber' : 'green';
}

function updatePhosphorUI(mode: PhosphorMode): void {
  currentPhosphor = mode;
  document.documentElement.dataset.phosphor = mode;
  const phosphorBtn = document.getElementById('phosphor-toggle');
  if (phosphorBtn) {
    phosphorBtn.textContent = mode === 'green' ? 'CRT: Grün' : 'CRT: Amber';
  }
}

const prefersDarkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function getColorSchemeMeta(): HTMLMetaElement | null {
  return document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
}

function readStoredSchemeOverride(): ColorScheme | null {
  try {
    const val = localStorage.getItem(COLOR_SCHEME_STORAGE_KEY);
    if (val === 'light' || val === 'dark') {
      memorySchemeOverride = val;
      return val;
    }
    memorySchemeOverride = null;
    return null;
  } catch {
    return memorySchemeOverride;
  }
}

function writeStoredSchemeOverride(override: ColorScheme | null): void {
  memorySchemeOverride = override;
  try {
    if (override === null) {
      localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
    } else {
      localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, override);
    }
  } catch {
    // Storage blocked: still apply in-memory override to document meta
  }
}

function getSystemScheme(): ColorScheme {
  return prefersDarkQuery.matches ? 'dark' : 'light';
}

function getResolvedColorScheme(): ColorScheme {
  const override = readStoredSchemeOverride();
  return override ?? getSystemScheme();
}

function syncThemeColorMetas(override: ColorScheme | null): void {
  const palette = THEME_BG_COLORS[currentPhosphor];
  const lightThemeMeta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"][media*="light"]',
  );
  const darkThemeMeta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"][media*="dark"]',
  );
  if (lightThemeMeta) {
    lightThemeMeta.content = override ? palette[override] : palette.light;
  }
  if (darkThemeMeta) {
    darkThemeMeta.content = override ? palette[override] : palette.dark;
  }
}

function syncColorSchemePresentation(): ColorScheme {
  const override = readStoredSchemeOverride();
  const resolved: ColorScheme = override ?? getSystemScheme();
  const schemeChanged = lastSyncedScheme !== resolved;
  lastSyncedScheme = resolved;

  const schemeMeta = getColorSchemeMeta();
  if (schemeMeta) {
    schemeMeta.content = override ?? 'light dark';
  }

  // Automatically pair Light Mode with Amber CRT and Dark Mode with Green CRT
  if (schemeChanged) {
    const preferredPhosphor = defaultPhosphorForScheme(resolved);
    updatePhosphorUI(preferredPhosphor);
    stageController?.setPhosphorMode(preferredPhosphor);
  }

  syncThemeColorMetas(override);
  stageController?.setColorScheme(resolved);
  return resolved;
}

function toggleColorScheme(): void {
  const systemScheme = getSystemScheme();
  const currentRendered = getResolvedColorScheme();
  const target: ColorScheme = currentRendered === 'dark' ? 'light' : 'dark';

  // Two-state toggle logic: store literal override only when diverging from system;
  // remove stored entry when returning to system so future OS changes are honored.
  if (target === systemScheme) {
    writeStoredSchemeOverride(null);
  } else {
    writeStoredSchemeOverride(target);
  }
  syncColorSchemePresentation();
}

function applyThemePreference(mode: ThemePreference): void {
  writeStoredSchemeOverride(mode === 'system' ? null : mode);
  syncColorSchemePresentation();
}

function installDialogClosedByFallback(): void {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const isOutside = (e: PointerEvent, dialog: HTMLDialogElement) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll<HTMLDialogElement>('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e, dialog)) dialog.close();
    });
  }
}

function openLightbox(app: VibeApp): void {
  const dialog = document.getElementById('lightbox') as HTMLDialogElement | null;
  const titleEl = document.getElementById('lightbox-title');
  const imgEl = document.getElementById('lightbox-img') as HTMLImageElement | null;
  const captionEl = document.getElementById('lightbox-caption');
  const linksEl = document.getElementById('lightbox-links');
  if (!dialog || !titleEl || !imgEl || !captionEl || !linksEl) return;

  titleEl.textContent = app.name;
  imgEl.src = app.image;
  imgEl.alt = `${app.name} — ${app.tagline}`;
  imgEl.width = app.imageWidth;
  imgEl.height = app.imageHeight;
  captionEl.textContent = `${app.tagline} (${app.version})`;

  linksEl.replaceChildren();
  const addLink = (label: string, href: string, extraClass = '') => {
    const a = document.createElement('a');
    a.className = extraClass ? `btn text-btn ${extraClass}` : 'btn text-btn';
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = label;
    linksEl.appendChild(a);
  };
  addLink('GitHub Repo ↗', app.github);
  if (app.productUrl) addLink('Produktseite ↗', app.productUrl);
  if (app.liveUrl) addLink('Live-App starten ↗', app.liveUrl);
  if (app.promoVideos) {
    for (const v of app.promoVideos) {
      addLink(`▶ ${v.label} ↗`, v.url, 'btn-promo');
    }
  }

  dialog.showModal();
}

function createAppArticle(app: VibeApp, index: number, total: number): HTMLElement {
  const article = document.createElement('article');
  article.className = 'app-entry';
  article.id = `app-${app.slug}`;
  article.dataset.category = app.category;
  if (app.promoVideos && app.promoVideos.length > 0) {
    article.dataset.hasVideo = 'true';
  }

  // Large frameless app title with icon on normal page background
  const h3 = document.createElement('h3');
  h3.className = 'app-title';
  if (app.icon) {
    const icon = document.createElement('img');
    icon.className = 'app-icon';
    icon.src = app.icon;
    icon.alt = '';
    icon.width = 56;
    icon.height = 56;
    icon.loading = 'lazy';
    icon.decoding = 'async';
    h3.appendChild(icon);
  }
  const titleText = document.createElement('span');
  titleText.textContent = app.name;
  h3.appendChild(titleText);
  article.appendChild(h3);

  // Version & Category subtitle
  const meta = document.createElement('p');
  meta.className = 'app-meta';
  meta.textContent = `${app.version} · ${app.categoryLabel}`;
  article.appendChild(meta);

  // Dashed skill chips
  const skillsUl = document.createElement('ul');
  skillsUl.className = 'skills';
  skillsUl.setAttribute('aria-label', `Technologien für ${app.name}`);
  for (const skill of app.skills) {
    const li = document.createElement('li');
    li.textContent = skill;
    skillsUl.appendChild(li);
  }
  article.appendChild(skillsUl);

  // Tagline & Description
  const tagline = document.createElement('p');
  tagline.className = 'app-tagline';
  tagline.textContent = app.tagline;
  article.appendChild(tagline);

  const desc = document.createElement('p');
  desc.className = 'app-desc';
  desc.textContent = app.description;
  article.appendChild(desc);

  // Optional collapsible "mehr..." deep-dive (edh.dev Writing Buddy homage!)
  if (app.moreDetails && app.moreDetails.length > 0) {
    const wrap = document.createElement('div');
    wrap.className = 'collapse-wrap';

    const content = document.createElement('div');
    content.className = 'collapse-content';
    content.id = `more-${app.slug}`;
    content.hidden = true;
    for (const para of app.moreDetails) {
      const p = document.createElement('p');
      p.textContent = para;
      content.appendChild(p);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn collapse-btn';
    btn.textContent = 'mehr …';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', content.id);
    btn.addEventListener('click', () => {
      const opening = content.hidden;
      content.hidden = !opening;
      btn.setAttribute('aria-expanded', String(opening));
      btn.textContent = opening ? 'weniger' : 'mehr …';
    });

    wrap.appendChild(content);
    wrap.appendChild(btn);
    article.appendChild(wrap);
  }

  // Action links row
  const linksDiv = document.createElement('div');
  linksDiv.className = 'app-links';

  const makeLink = (label: string, href: string, secondary = false) => {
    const a = document.createElement('a');
    a.className = secondary ? 'btn btn-secondary' : 'btn';
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = label;
    linksDiv.appendChild(a);
  };

  makeLink(`GitHub (${app.name}) ↗`, app.github, false);
  // Keep visible text concise while preserving disambiguated accessible name (WCAG 2.5.3 Label in Name!)
  const ghLink = linksDiv.lastElementChild as HTMLAnchorElement;
  ghLink.textContent = 'GitHub ↗';
  ghLink.setAttribute('aria-label', `GitHub Repository für ${app.name}`);

  if (app.productUrl) {
    makeLink('Produktseite ↗', app.productUrl, true);
    (linksDiv.lastElementChild as HTMLAnchorElement).setAttribute(
      'aria-label',
      `Produktseite für ${app.name} auf krocon.de`,
    );
  }
  if (app.liveUrl) {
    makeLink('Live-App ↗', app.liveUrl, false);
    (linksDiv.lastElementChild as HTMLAnchorElement).setAttribute(
      'aria-label',
      `Live-App für ${app.name} öffnen`,
    );
  }
  if (app.promoVideos) {
    for (const video of app.promoVideos) {
      const a = document.createElement('a');
      a.className = 'btn btn-promo';
      a.href = video.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = `▶ ${video.label} ↗`;
      a.setAttribute('aria-label', `${video.label} für ${app.name} auf YouTube ansehen`);
      linksDiv.appendChild(a);
    }
  }
  article.appendChild(linksDiv);

  // Clickable high-res screenshot frame opening native <dialog> lightbox
  const mediaBtn = document.createElement('button');
  mediaBtn.type = 'button';
  mediaBtn.className = 'app-media-btn';
  mediaBtn.setAttribute('aria-label', `Screenshot von ${app.name} vergrößern`);
  mediaBtn.addEventListener('click', () => openLightbox(app));

  const img = document.createElement('img');
  img.src = app.image;
  img.alt = `Screenshot von ${app.name}: ${app.tagline}`;
  img.width = app.imageWidth;
  img.height = app.imageHeight;
  img.loading = index < 2 ? 'eager' : 'lazy';
  img.decoding = 'async';
  mediaBtn.appendChild(img);
  article.appendChild(mediaBtn);

  // Dashed divider after each item except the last
  if (index < total - 1) {
    const hr = document.createElement('hr');
    hr.className = 'mini-divider';
    hr.setAttribute('aria-hidden', 'true');
    article.appendChild(hr);
  }

  return article;
}

function renderAppsList(): void {
  const container = document.getElementById('apps-list');
  if (!container) return;
  const frag = document.createDocumentFragment();
  VIBE_APPS.forEach((app, idx) => {
    frag.appendChild(createAppArticle(app, idx, VIBE_APPS.length));
  });
  container.replaceChildren(frag);
}

function applyCategoryFilter(category: 'all' | 'video' | AppCategory): void {
  currentFilter = category;
  const entries = document.querySelectorAll<HTMLElement>('.app-entry');
  let visibleCount = 0;

  entries.forEach((entry) => {
    const match =
      category === 'all' ||
      (category === 'video' ? entry.dataset.hasVideo === 'true' : entry.dataset.category === category);
    entry.hidden = !match;
    if (match) visibleCount++;
  });

  document.querySelectorAll<HTMLButtonElement>('.filter-btn').forEach((btn) => {
    const active = btn.dataset.filter === category;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  const status = document.getElementById('filter-status');
  if (status) {
    const labelMap: Record<'all' | 'video' | AppCategory, string> = {
      all: `Zeige alle ${visibleCount} Vibe-Coding-Apps`,
      commander: `Zeige ${visibleCount} Apps der Commander Suite`,
      'audio-creative': `Zeige ${visibleCount} Audio- & Kreativ-Apps`,
      'dev-web': `Zeige ${visibleCount} Dev- & Web-Labs`,
      video: `Zeige ${visibleCount} Apps mit YouTube-Promo-Video`,
    };
    status.textContent = labelMap[category];
  }
}

function scrollToApp(slug: string): void {
  if (currentFilter !== 'all') {
    applyCategoryFilter('all');
  }
  const el = document.getElementById(`app-${slug}`);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function setupScreenshotRevealFallback(): void {
  if (
    CSS.supports('(animation-timeline: view()) and (animation-range: entry)') ||
    !window.matchMedia('(prefers-reduced-motion: no-preference)').matches ||
    !('IntersectionObserver' in window)
  ) {
    return;
  }

  const targets = document.querySelectorAll<HTMLElement>('.app-media-btn');
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.remove('reveal-pending');
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.12 },
  );

  targets.forEach((el) => {
    el.classList.add('reveal-fallback', 'reveal-pending');
    observer.observe(el);
  });
}

function setupUI(): void {
  renderAppsList();
  installDialogClosedByFallback();
  setupScreenshotRevealFallback();
  syncColorSchemePresentation();

  // Light / Dark color-scheme toggle + OS preference & cross-tab storage sync
  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    toggleColorScheme();
  });
  prefersDarkQuery.addEventListener('change', () => {
    // Never remove a stored override on OS change; only re-sync resolved presentation
    syncColorSchemePresentation();
  });
  window.addEventListener('storage', (e) => {
    if (e.key === COLOR_SCHEME_STORAGE_KEY || e.key === null) {
      syncColorSchemePresentation();
    }
  });

  // Category filter buttons
  document.querySelectorAll<HTMLButtonElement>('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const filter = (btn.dataset.filter as 'all' | 'video' | AppCategory) || 'all';
      applyCategoryFilter(filter);
    });
  });

  // Slide-in charcoal navigation drawer
  const menuToggle = document.getElementById('menu-toggle') as HTMLButtonElement | null;
  const menuDrawer = document.getElementById('menu-drawer');
  const setMenuOpen = (open: boolean) => {
    document.body.classList.toggle('menu-open', open);
    menuToggle?.setAttribute('aria-expanded', String(open));
    menuToggle?.setAttribute('aria-label', open ? 'Menü schließen' : 'Menü öffnen');
    menuDrawer?.setAttribute('aria-hidden', String(!open));
  };

  menuToggle?.addEventListener('click', () => {
    setMenuOpen(!document.body.classList.contains('menu-open'));
  });

  document.querySelectorAll<HTMLAnchorElement>('[data-menu-link]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const href = link.getAttribute('href');
      setMenuOpen(false);
      if (href === '#top') {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('menu-open')) {
      setMenuOpen(false);
      menuToggle?.focus();
    }
  });

  // Legal modal & Back to top
  const legalDialog = document.getElementById('legal-dialog') as HTMLDialogElement | null;
  document.getElementById('open-legal-btn')?.addEventListener('click', () => {
    legalDialog?.showModal();
  });
  document.getElementById('back-to-top-btn')?.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Tip bar button runs "help" on the Apple //c terminal!
  document.getElementById('tip-terminal-btn')?.addEventListener('click', () => {
    stageController?.focusTerminal();
    stageController?.runCommand('help');
  });

  // Track whether user scrolled past hero for clean CRT control fade-out
  const updatePastHero = () => {
    const past = window.scrollY > window.innerHeight * 1.45;
    document.body.classList.toggle('past-hero', past);
    if (past && document.activeElement instanceof HTMLElement && document.activeElement.classList.contains('crt-ctrl')) {
      document.activeElement.blur();
    }
  };
  window.addEventListener('scroll', updatePastHero, { passive: true });
  updatePastHero();
}

async function boot(): Promise<void> {
  setupUI();

  const loadingEl = document.getElementById('loading');
  const loadingItemsEl = document.getElementById('loading-items');
  const loadingProgressEl = document.getElementById('loading-bar-progress');
  const canvas = document.getElementById('webgl') as HTMLCanvasElement | null;
  const textarea = document.getElementById('terminal-input') as HTMLTextAreaElement | null;
  const phosphorBtn = document.getElementById('phosphor-toggle') as HTMLButtonElement | null;
  const faceBtn = document.getElementById('face-toggle') as HTMLButtonElement | null;
  const motionBtn = document.getElementById('motion-toggle') as HTMLButtonElement | null;

  const dismissLoader = () => {
    if (!loadingEl) return;
    if (loadingItemsEl) loadingItemsEl.textContent = 'Apple //c bereit!';
    if (loadingProgressEl) loadingProgressEl.style.transform = 'scaleX(1)';
    window.setTimeout(() => {
      loadingEl.classList.add('is-hiding');
    }, 180);
    window.setTimeout(() => {
      loadingEl.classList.add('is-hidden');
    }, 560);
  };

  if (!canvas || !textarea) {
    dismissLoader();
    return;
  }

  try {
    const initialScheme = getResolvedColorScheme();
    const initialPhosphor = defaultPhosphorForScheme(initialScheme);
    updatePhosphorUI(initialPhosphor);

    stageController = await initRetroStage({
      canvas,
      textarea,
      initialColorScheme: initialScheme,
      initialPhosphor,
      onLoadProgress: (loaded, total, label) => {
        if (loadingItemsEl) {
          loadingItemsEl.textContent = `${loaded} von ${total} geladen: ${label}`;
        }
        if (loadingProgressEl) {
          loadingProgressEl.style.transform = `scaleX(${Math.min(1, loaded / total)})`;
        }
      },
      onLoadComplete: () => {
        document.body.classList.add('webgl-ready');
        dismissLoader();
      },
      onOpenApp: scrollToApp,
      onPhosphorUpdate: (mode) => {
        updatePhosphorUI(mode);
        syncThemeColorMetas(readStoredSchemeOverride());
      },
      onThemeChange: (mode) => {
        applyThemePreference(mode);
      },
    });

    // Wire top-right CRT controls
    phosphorBtn?.addEventListener('click', () => {
      stageController?.togglePhosphor();
    });

    faceBtn?.addEventListener('click', () => {
      const idx = stageController?.cycleFace() ?? 0;
      if (faceBtn) {
        faceBtn.textContent = `Kopf ${idx + 1}/3`;
      }
    });

    // WCAG 2.2.2 Pause / Play control for persistent 3D/CRT motion (label toggles, no aria-pressed)
    motionBtn?.addEventListener('click', () => {
      if (!stageController) return;
      const nextPaused = !stageController.isPaused();
      stageController.setPaused(nextPaused);
      motionBtn.textContent = nextPaused ? 'Play' : 'Pause';
    });
  } catch (err) {
    console.error('WebGL stage fallback:', err);
    if (canvas) canvas.style.display = 'none';
    dismissLoader();
  }
}

void boot();
