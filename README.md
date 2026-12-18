# Dr. Marc Kronberg — Vibe-Coding Portfolio (Apple //c)

Interaktive Retro-Portfolio-Seite im **Hell- & Dunkel-Modus** (Snow-White-Archival-Studio & dunkler CRT-Phosphor-Look) für alle **21 MIT-lizenzierten Vibe-Coding-Apps** von [Dr. Marc Kronberg](https://krocon.de/) mit einem in Three.js modellierten **1984 Apple //c & Monitor //c**.

## Highlights

- **Prozedurales 3D-Modell des Apple //c (Snow White / Frog Design):** Apple Monitor //c auf geschwungenem C-Standfuß, 63-Tasten-Keyboard, Lüftungsschlitze, Regenbogen-`//c`-Badges, seitliches 5,25"-Diskettenlaufwerk inkl. blinkender `DISK USE`-LED und dezenter CRT-Phosphor-Ausleuchtung.
- **Mehrstufige CRT-Phosphor-Shader-Pipeline:** Gekrümmte CRT-Röhre (`uBulge`), Phosphor-Nachleuchten (Ping-Pong-Buffer), Scanlines, Refresh-Sweep, optischer Phosphor-Bloom sowie umschaltbares Phosphor-Theme (**Apple //c P31 Grün** ↔ **Classic Amber**).
- **Rotierende 3D-Stipple-Portrait-Büste:** Alle drei echten Portraits sind als 4×4-Bayer-gerasterte 3D-Phosphor-Büste direkt in der virtuellen CRT-Szene gerendert (`Kopf 1/3` oder Terminal-Befehl `face`).
- **Adaptiver Light-/Dark-Mode & CRT-Phosphor:** Folgt automatisch der Systemeinstellung (`prefers-color-scheme`) mit manuellem Umschalter (`Hell` / `Dunkel` oben rechts), passender 3D-Studiobeleuchtung und synchronisiertem Phosphor-Theme (**Apple //c P31 Grün** ↔ **Classic Amber**).
- **Interaktives Apple-IIc-Terminal (`KROCON-SH`):** Direkt auf dem Monitor tippen (`help`, `apps`, `open <slug>`, `ls`, `cd`, `cat`, `neofetch`, `face`, `theme light|dark|auto`, `color green|amber`, `10`, `home`).
- **Alle 21 Vibe-Coding-Apps** mit Kategorie-Filter, erweiterbaren Details (`mehr …`), App-Icons, nativer `<dialog>`-Screenshot-Lightbox und direkten GitHub-, Produkt- und Live-App-Links.
- **100 % DSGVO-freundlich & lokal:** Alle Schriften (`Press Start 2P`, `Silkscreen`, `IBM Plex Mono`) und WebP-Assets werden ohne externe CDNs oder Tracker selbst ausgeliefert.

## Entwicklung & Build

```bash
pnpm install
pnpm dev      # Entwicklungsserver starten
pnpm build    # TypeScript-Prüfung + Produktions-Build in dist/
pnpm preview  # Produktions-Build lokal prüfen
```

Durch `base: './'` in `vite.config.ts` lässt sich `dist/` ohne Anpassung sowohl auf GitHub Pages (`https://krocon.github.io/vibe-coding/`) als auch unter einem Unterpfad auf `krocon.de` deployen.
