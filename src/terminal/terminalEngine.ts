import { PROFILE, VIBE_APPS } from '../data/apps';
import type { PhosphorMode } from '../scene/crtPipeline';

interface FSNode {
  type: 'dir' | 'file';
  children?: Record<string, FSNode>;
  content?: string;
}

export type ThemePreference = 'light' | 'dark' | 'system';

export interface TerminalCallbacks {
  onModeChange: (isHome: boolean) => void;
  onPhosphorChange: (mode: PhosphorMode) => void;
  onThemeChange?: (mode: ThemePreference) => void;
  onCycleFace: () => number;
  onOpenApp: (slug: string) => void;
  onDiskActivity: () => void;
  onDirty: () => void;
}

function buildVirtualFS(): FSNode {
  const appFiles: Record<string, FSNode> = {};
  for (const app of VIBE_APPS) {
    appFiles[`${app.slug}.md`] = {
      type: 'file',
      content: [
        `# ${app.name} (${app.version})`,
        `${app.tagline}`,
        '',
        app.description,
        '',
        `Stack: ${app.skills.join(' · ')}`,
        `GitHub: ${app.github}`,
        ...(app.productUrl ? [`Web: ${app.productUrl}`] : []),
        ...(app.liveUrl ? [`Live: ${app.liveUrl}`] : []),
        ...(app.promoVideos ? app.promoVideos.map((v) => `${v.label}: ${v.url}`) : []),
        '',
        `Tipp: Tippe "open ${app.slug}" um direkt dorthin zu scrollen!`,
      ].join('\n'),
    };
  }

  return {
    type: 'dir',
    children: {
      about: {
        type: 'dir',
        children: {
          'marc.md': {
            type: 'file',
            content: [
              '# Dr. Marc Kronberg',
              'Dr. rer. nat., Dipl.-Chem. · EDV seit 1989',
              'Selbststaendiger Frontend-Architekt & GUI-Experte seit 2002',
              '',
              'Vibe-Coding Philosophie:',
              'KI-gestuetzte Entwicklung mit Coding Agents (Claude, Cursor,',
              'Antigravity, Copilot) - Architektur, UX und Qualitaetssicherung',
              'bleiben dabei konsequent in meiner Hand.',
              '',
              'Flaggschiff-OSS: GUI Expert Table (gui.expert)',
              'Standort: Koenigstein im Taunus (Rhein-Main)',
            ].join('\n'),
          },
          'stack.txt': {
            type: 'file',
            content: [
              'SPRACHEN : TypeScript, Rust, Java, Kotlin, Python, SQL',
              'FRONTEND : Angular 22 (zoneless), Web Components, React, Vue',
              'DESKTOP  : Tauri 2 (macOS, Windows, Linux), WebAssembly',
              'METHODEN : Clean Code, TDD, DDD, MCP, ACP, Vibe-Coding',
            ].join('\n'),
          },
        },
      },
      apps: {
        type: 'dir',
        children: appFiles,
      },
      contact: {
        type: 'dir',
        children: {
          'kontakt.txt': {
            type: 'file',
            content: [
              '# Kontakt - Dr. Marc Kronberg',
              '',
              `E-Mail  : ${PROFILE.email}`,
              `Business: ${PROFILE.businessEmail}`,
              `Telefon : ${PROFILE.phone}`,
              `Web     : ${PROFILE.website}`,
              `GitHub  : ${PROFILE.github}`,
              `YouTube : ${PROFILE.youtube}`,
              `Xing    : ${PROFILE.xing}`,
            ].join('\n'),
          },
        },
      },
      system: {
        type: 'dir',
        children: {
          'apple-iic.txt': {
            type: 'file',
            content: [
              'APPLE //c HARDWARE SPEC (1984 / FROG DESIGN)',
              '--------------------------------------------',
              'CPU    : MOS 65C02 @ 1.023 MHz',
              'RAM    : 128 KB (erweitert fuer Vibe-Coding)',
              'DRIVE  : Built-in 5.25" Disk IIc (140 KB)',
              'VIDEO  : Apple Monitor //c 9" P31 Phosphor CRT',
              'OS     : ProDOS 8 / KROCON-OS 2.6 LTS',
            ].join('\n'),
          },
        },
      },
    },
  };
}

export class AppleIIcTerminal {
  private fs: FSNode = buildVirtualFS();
  private cwd: string[] = [];
  private isHome = true;
  private inputBuffer = '';
  private lines: string[] = [];
  private history: string[] = [];
  private historyIdx = -1;
  private scrollOffset = 0;
  private cursorVisible = true;
  private callbacks: TerminalCallbacks;

  constructor(callbacks: TerminalCallbacks) {
    this.callbacks = callbacks;
  }

  public getIsHome(): boolean {
    return this.isHome;
  }

  public handleInputValue(val: string): void {
    this.inputBuffer = val.replace(/\r?\n/g, '').slice(0, 48);
    this.callbacks.onDirty();
  }

  public handleKeyDown(e: KeyboardEvent, textarea: HTMLTextAreaElement): void {
    if (e.key === 'Enter') {
      e.preventDefault();
      const cmd = this.inputBuffer.trim();
      this.inputBuffer = '';
      textarea.value = '';
      if (cmd.length > 0) {
        this.history.unshift(cmd);
        this.historyIdx = -1;
        this.executeCommand(cmd);
      } else if (!this.isHome) {
        this.pushLines([`${this.promptText()}`]);
      }
      this.callbacks.onDirty();
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!this.isHome && this.scrollOffset < Math.max(0, this.lines.length - 16)) {
        this.scrollOffset += 2;
      } else if (this.history.length > 0) {
        this.historyIdx = Math.min(this.historyIdx + 1, this.history.length - 1);
        this.inputBuffer = this.history[this.historyIdx];
        textarea.value = this.inputBuffer;
      }
      this.callbacks.onDirty();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!this.isHome && this.scrollOffset > 0) {
        this.scrollOffset = Math.max(0, this.scrollOffset - 2);
      } else if (this.historyIdx > 0) {
        this.historyIdx--;
        this.inputBuffer = this.history[this.historyIdx];
        textarea.value = this.inputBuffer;
      } else {
        this.historyIdx = -1;
        this.inputBuffer = '';
        textarea.value = '';
      }
      this.callbacks.onDirty();
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      this.autocomplete(textarea);
      this.callbacks.onDirty();
    }
  }

  public runProgrammaticCommand(cmd: string): void {
    this.executeCommand(cmd);
    this.callbacks.onDirty();
  }

  private autocomplete(textarea: HTMLTextAreaElement): void {
    const parts = this.inputBuffer.split(/\s+/);
    const commands = ['help', 'ls', 'cd', 'cat', 'show', 'apps', 'videos', 'open', 'about', 'contact', 'face', 'color', 'theme', 'mode', 'neofetch', 'clear', 'home', 'pwd', 'whoami'];
    if (parts.length <= 1) {
      const match = commands.find((c) => c.startsWith(parts[0].toLowerCase()));
      if (match) {
        this.inputBuffer = match;
        textarea.value = match;
      }
      return;
    }
    const verb = parts[0].toLowerCase();
    const prefix = parts[parts.length - 1].toLowerCase();
    if (verb === 'open') {
      const app = VIBE_APPS.find((a) => a.slug.startsWith(prefix));
      if (app) {
        this.inputBuffer = `open ${app.slug}`;
        textarea.value = this.inputBuffer;
      }
      return;
    }
    const dir = this.resolveNode(this.cwd);
    if (dir?.children) {
      const entry = Object.keys(dir.children).find((k) => k.toLowerCase().startsWith(prefix));
      if (entry) {
        parts[parts.length - 1] = entry;
        this.inputBuffer = parts.join(' ');
        textarea.value = this.inputBuffer;
      }
    }
  }

  private promptText(): string {
    const path = this.cwd.length === 0 ? '~' : `~/${this.cwd.join('/')}`;
    return `marc@iic:${path}$`;
  }

  private resolveNode(segments: string[]): FSNode | null {
    let curr: FSNode = this.fs;
    for (const seg of segments) {
      if (curr.type !== 'dir' || !curr.children || !curr.children[seg]) return null;
      curr = curr.children[seg];
    }
    return curr;
  }

  private pushLines(newLines: string[]): void {
    for (const raw of newLines) {
      // Wrap lines cleanly to 46 chars for crisp 4:3 CRT legibility
      if (raw.length <= 46) {
        this.lines.push(raw);
      } else {
        const words = raw.split(' ');
        let line = '';
        for (const w of words) {
          if ((line + ' ' + w).trim().length > 46) {
            if (line) this.lines.push(line);
            line = w;
          } else {
            line = line ? `${line} ${w}` : w;
          }
        }
        if (line) this.lines.push(line);
      }
    }
    if (this.lines.length > 260) {
      this.lines = this.lines.slice(-260);
    }
    this.scrollOffset = 0;
  }

  private enterConsoleMode(cmdEcho: string): void {
    if (this.isHome) {
      this.isHome = false;
      this.lines = [];
      this.callbacks.onModeChange(false);
    }
    this.pushLines([`${this.promptText()} ${cmdEcho}`]);
  }

  private executeCommand(rawCmd: string): void {
    const [cmdRaw, ...args] = rawCmd.trim().split(/\s+/);
    const cmd = cmdRaw.toLowerCase();
    this.callbacks.onDiskActivity();

    if (cmd === 'clear' || cmd === 'home' || cmd === 'exit') {
      this.isHome = true;
      this.lines = [];
      this.scrollOffset = 0;
      this.callbacks.onModeChange(true);
      return;
    }

    if (cmd === 'face' || cmd === 'avatar') {
      const idx = this.callbacks.onCycleFace();
      if (!this.isHome) {
        this.isHome = true;
        this.callbacks.onModeChange(true);
      } else {
        // Brief disk LED flicker; stays on home screen so Marc's new 3D bust is immediately visible!
        void idx;
      }
      return;
    }

    if (cmd === 'color' || cmd === 'theme' || cmd === 'mode' || cmd === 'phosphor') {
      const arg = (args[0] || '').toLowerCase();
      if (arg === 'light' || arg === 'hell') {
        this.callbacks.onThemeChange?.('light');
        if (!this.isHome) {
          this.enterConsoleMode(rawCmd);
          this.pushLines(['Farbschema umgeschaltet: LIGHT MODE (Snow White)']);
        }
      } else if (arg === 'dark' || arg === 'dunkel') {
        this.callbacks.onThemeChange?.('dark');
        if (!this.isHome) {
          this.enterConsoleMode(rawCmd);
          this.pushLines(['Farbschema umgeschaltet: DARK MODE (CRT Studio)']);
        }
      } else if (arg === 'auto' || arg === 'system') {
        this.callbacks.onThemeChange?.('system');
        if (!this.isHome) {
          this.enterConsoleMode(rawCmd);
          this.pushLines(['Farbschema: SYSTEM (folgt OS-Einstellung)']);
        }
      } else if (arg === 'amber' || arg === 'orange') {
        this.callbacks.onPhosphorChange('amber');
        if (!this.isHome) {
          this.enterConsoleMode(rawCmd);
          this.pushLines(['CRT-Phosphor umgeschaltet: AMBER (P3 Classic)']);
        }
      } else if (arg === 'green' || arg === 'gruen' || arg === 'apple') {
        this.callbacks.onPhosphorChange('green');
        if (!this.isHome) {
          this.enterConsoleMode(rawCmd);
          this.pushLines(['CRT-Phosphor umgeschaltet: P31 GRUEN (Apple //c)']);
        }
      } else {
        this.enterConsoleMode(rawCmd);
        this.pushLines([
          'Nutzung:',
          '  theme light | dark | auto   Hell/Dunkel/System',
          '  color green | amber         CRT-Phosphorfarbe',
        ]);
      }
      return;
    }

    if (cmd === 'open') {
      const slug = (args[0] || '').toLowerCase().replace(/\.md$/, '');
      const found = VIBE_APPS.find((a) => a.slug === slug || a.name.toLowerCase().includes(slug));
      this.enterConsoleMode(rawCmd);
      if (found) {
        this.pushLines([`Oeffne ${found.name} im Portfolio...`]);
        this.callbacks.onOpenApp(found.slug);
      } else {
        this.pushLines([`App "${slug}" nicht gefunden. Tippe "apps" fuer Liste.`]);
      }
      return;
    }

    this.enterConsoleMode(rawCmd);

    switch (cmd) {
      case 'help':
      case '?':
        this.pushLines([
          '=== KROCON-SH v2.6 (Apple //c ProDOS) ===',
          'Befehle:',
          '  apps            Alle 21 Vibe-Coded Apps listen',
          '  videos          Alle 11 YouTube-Promo-Videos',
          '  open <app>      Direkt zu einer App scrollen',
          '  ls / cd / cat   Dateisystem erkunden (~/)',
          '  about           Profil Dr. Marc Kronberg',
          '  contact         Kontakt & Links anzeigen',
          '  face            Portrait-Bueste wechseln (1-3)',
          '  theme light|dark|auto  Hell-/Dunkel-Modus',
          '  color green|amber      CRT-Phosphor umschalten',
          '  neofetch        Apple //c Systeminfos',
          '  home / clear    Zurueck zum Startbildschirm',
          '',
          'Tipp: Pfeiltasten Hoch/Runter zum Scrollen!',
        ]);
        break;

      case 'whoami':
        this.pushLines([
          'Dr. Marc Kronberg (krocon)',
          'Frontend-Architekt · GUI-Experte · Vibe-Coder',
        ]);
        break;

      case 'pwd':
        this.pushLines([this.cwd.length ? `/home/marc/${this.cwd.join('/')}` : '/home/marc']);
        break;

      case 'ls':
      case 'dir':
      case 'catalog': {
        const target = args[0] ? this.resolvePath(args[0]) : this.cwd;
        const node = target ? this.resolveNode(target) : null;
        if (!node || node.type !== 'dir' || !node.children) {
          this.pushLines([`ls: Verzeichnis nicht gefunden`]);
        } else {
          const entries = Object.entries(node.children).map(([k, v]) =>
            v.type === 'dir' ? `${k}/` : k,
          );
          for (let i = 0; i < entries.length; i += 2) {
            const left = entries[i].padEnd(23, ' ');
            const right = entries[i + 1] ?? '';
            this.pushLines([`${left}${right}`]);
          }
        }
        break;
      }

      case 'cd': {
        const dest = args[0] || '~';
        const resolved = this.resolvePath(dest);
        const node = resolved ? this.resolveNode(resolved) : null;
        if (!resolved || !node || node.type !== 'dir') {
          this.pushLines([`cd: ${dest}: Kein Verzeichnis`]);
        } else {
          this.cwd = resolved;
        }
        break;
      }

      case 'cat':
      case 'show':
      case 'type': {
        const targetArg = args[0];
        if (!targetArg || targetArg === '-all') {
          const dir = this.resolveNode(this.cwd);
          if (dir?.children) {
            const files = Object.entries(dir.children).filter(([, v]) => v.type === 'file');
            if (files.length === 0) {
              this.pushLines(['Keine Dateien in diesem Ordner. Probiere "cd about"']);
            } else {
              for (const [, f] of files.slice(0, 3)) {
                this.pushLines((f.content || '').split('\n'));
                this.pushLines(['']);
              }
            }
          }
        } else {
          const resolved = this.resolvePath(targetArg);
          const node = resolved ? this.resolveNode(resolved) : null;
          if (!node || node.type !== 'file') {
            this.pushLines([`show: ${targetArg}: Datei nicht gefunden`]);
          } else {
            this.pushLines((node.content || '').split('\n'));
          }
        }
        break;
      }

      case 'apps':
        this.pushLines([
          `=== ${VIBE_APPS.length} VIBE-CODED APPS (MIT) ===`,
          ...VIBE_APPS.map((a, i) => `${String(i + 1).padStart(2, '0')}. ${a.slug.padEnd(20, ' ')} [${a.categoryLabel}]`),
          '',
          'Tippe "open <slug>" oder "cat apps/<slug>.md"',
        ]);
        break;

      case 'videos':
      case 'promo':
        this.pushLines([
          '=== 11 YOUTUBE PROMO-VIDEOS (SHORTS) ===',
          ...VIBE_APPS.flatMap((a) =>
            (a.promoVideos || []).map((v) => `${a.name.padEnd(20, ' ')} ${v.url}`),
          ),
          `${'GUI Expert Table'.padEnd(20, ' ')} ${PROFILE.guiExpertPromo}`,
        ]);
        break;

      case 'about': {
        const node = this.resolveNode(['about', 'marc.md']);
        this.pushLines((node?.content || '').split('\n'));
        break;
      }

      case 'contact':
      case 'kontakt': {
        const node = this.resolveNode(['contact', 'kontakt.txt']);
        this.pushLines((node?.content || '').split('\n'));
        break;
      }

      case 'neofetch':
      case 'sysinfo':
        this.pushLines([
          '     .:`     marc@apple-iic',
          '   .::::.    ----------------------',
          '  ::::::::   Host  : Apple //c (1984)',
          '  ::::::::   OS    : ProDOS 8 / KROCON-OS 2.6',
          '  ::::::::   CPU   : MOS 65C02 @ 1.023 MHz',
          '   `::::`    Stack : Rust · Tauri 2 · Angular 22',
          '             Apps  : 21 Vibe-Coded OSS Apps',
          '             Site  : https://krocon.de/',
        ]);
        break;

      case '10':
      case 'basic':
        this.pushLines([
          '10 PRINT "VIBE CODING ON APPLE //c ";',
          '20 GOTO 10',
          'RUN -> //\\//\\//\\//\\//\\//\\//\\//\\//\\//\\',
          'BREAK IN 20 (OK - bereit fuer mehr Apps!)',
        ]);
        break;

      case 'hello':
      case 'hi':
      case 'hallo':
        this.pushLines(['Hallo! Willkommen auf Marc Kronbergs Apple //c!']);
        break;

      default:
        this.pushLines([
          `Unbekannter Befehl: "${cmd}"`,
          'Tippe "help" fuer alle Befehle oder "home".',
        ]);
    }
  }

  private resolvePath(pathStr: string): string[] | null {
    if (pathStr === '~' || pathStr === '/') return [];
    const base = pathStr.startsWith('~/') || pathStr.startsWith('/') ? [] : [...this.cwd];
    const cleaned = pathStr.replace(/^~\/?/, '').replace(/^\//, '');
    for (const part of cleaned.split('/').filter(Boolean)) {
      if (part === '.') continue;
      if (part === '..') {
        base.pop();
      } else {
        base.push(part);
      }
    }
    return base;
  }

  /**
   * Draws either the edh.dev-inspired Hero Welcome screen (left typography + bottom prompt,
   * leaving right side clear for Marc's 3D stippled rotating bust!) OR the active full-screen
   * scrollable Apple IIc console onto the monochrome CRT canvas.
   */
  public draw(ctx: CanvasRenderingContext2D, elapsed: number, reducedMotion: boolean): boolean {
    const blinkState = reducedMotion ? true : Math.floor(elapsed * 1.8) % 2 === 0;
    const blinkChanged = blinkState !== this.cursorVisible;
    this.cursorVisible = blinkState;

    const w = ctx.canvas.width;
    const h = ctx.canvas.height;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    if (this.isHome) {
      this.drawHomeScreen(ctx, w, h);
    } else {
      this.drawConsoleScreen(ctx, w, h);
    }
    return blinkChanged;
  }

  private drawHomeScreen(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const padX = 76;

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#eaeaea';

    // Top greeting (edh.dev homage: "Hallo, ich bin")
    ctx.font = '400 24px "Press Start 2P", monospace';
    ctx.fillText('Hallo, ich bin', padX, 112);

    // Signature inverted glowing phosphor title badge!
    const badgeX = padX - 8;
    const badgeY = 160;
    const badgeW = 474;
    const badgeH = 74;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(badgeX, badgeY, badgeW, badgeH);

    // Cutout dark text inside the glowing badge
    ctx.fillStyle = '#000000';
    ctx.font = '400 32px "Press Start 2P", monospace';
    ctx.fillText('Marc Kronberg', padX + 10, badgeY + 22);

    // Bullet subtitle lines
    ctx.fillStyle = '#ececec';
    ctx.font = '400 21px "Silkscreen", "Press Start 2P", monospace';
    ctx.fillText('▪ Frontend-Architekt', padX, 266);
    ctx.fillText('▪ Vibe-Coder & Maker', padX, 306);
    ctx.fillText('▪ 21 Open-Source Apps', padX, 346);

    // Subtle pixel status line separating hero from interactive prompt
    ctx.fillStyle = '#888888';
    ctx.font = '500 19px "IBM Plex Mono", monospace';
    ctx.fillText('Apple //c · ProDOS 8 · KROCON-OS 2.6', padX, 504);

    // Interactive prompt hint (exact edh.dev rhythm!)
    ctx.fillStyle = '#e4e4e4';
    ctx.font = '600 21px "IBM Plex Mono", monospace';
    ctx.fillText('++ Scrollen oder "help" tippen', padX, 548);

    // Live interactive command prompt
    const promptStr = `${this.promptText()} ${this.inputBuffer}`;
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 24px "IBM Plex Mono", monospace';
    ctx.fillText(promptStr, padX, 600);

    // Blinking phosphor block cursor
    if (this.cursorVisible) {
      const textWidth = ctx.measureText(promptStr).width;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(padX + textWidth + 6, 598, 16, 28);
    }

    // Tiny subtle right-corner badge beneath bust
    ctx.fillStyle = '#707070';
    ctx.font = '500 15px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText('krocon.de // MIT', w - 68, h - 66);
    ctx.textAlign = 'left';
  }

  private drawConsoleScreen(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const padX = 68;
    const topY = 66;
    const lineH = 31;
    const maxVisible = 18;

    // Header bar
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(padX, topY - 4, w - padX * 2, 34);
    ctx.fillStyle = '#000000';
    ctx.font = '400 16px "Press Start 2P", monospace';
    ctx.textBaseline = 'top';
    ctx.fillText('APPLE //c KROCON-SH  [↑/↓ Scroll · "home"]', padX + 12, topY + 6);

    // Visible output window
    const total = this.lines.length;
    const endIdx = Math.max(0, total - this.scrollOffset);
    const startIdx = Math.max(0, endIdx - maxVisible);
    const slice = this.lines.slice(startIdx, endIdx);

    ctx.fillStyle = '#e8e8e8';
    ctx.font = '500 21px "IBM Plex Mono", monospace';
    slice.forEach((line, idx) => {
      const y = topY + 48 + idx * lineH;
      if (line.startsWith('# ') || line.startsWith('===')) {
        ctx.fillStyle = '#ffffff';
      } else {
        ctx.fillStyle = '#dcdcdc';
      }
      ctx.fillText(line, padX, y);
    });

    // Bottom live input prompt
    const promptY = h - 86;
    ctx.fillStyle = '#555555';
    ctx.fillRect(padX, promptY - 12, w - padX * 2, 2);

    const promptStr = `${this.promptText()} ${this.inputBuffer}`;
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 23px "IBM Plex Mono", monospace';
    ctx.fillText(promptStr, padX, promptY);

    if (this.cursorVisible) {
      const tw = ctx.measureText(promptStr).width;
      ctx.fillRect(padX + tw + 6, promptY - 1, 15, 27);
    }
  }
}
