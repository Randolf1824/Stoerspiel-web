# Störspiel – Web-App

Die Web-Version der App (SPEC §11): Vue 3, TypeScript, Tailwind CSS. Sie läuft vollständig im Browser, ohne Server
und ohne Netz nach dem ersten Laden. Lizenz: GPL-3.0-or-later (`LICENSE`, `NOTICE`).

## Entwickeln
```bash
npm ci
npm run dev        # Entwicklungsserver auf http://localhost:5173
npm test           # alle Tests (brauchen testdata/)
npm run typecheck
npm run build      # nach dist/
npm run preview    # das Gebaute lokal ansehen (mit Service Worker und CSP)
```

Service Worker und Content Security Policy gibt es nur im Build. Aufbau und Schnittstellen: `ARCHITECTURE.md`.

## Ausliefern mit Docker
```bash
docker build -t stoerspiel-web .
# hinter einem Reverse-Proxy, der HTTPS macht:
docker run -d -p 8080:80 stoerspiel-web
# oder Caddy holt das Zertifikat selbst:
docker run -d -p 80:80 -p 443:443 -v caddy-data:/data -e SITE_ADDRESS=training.example.org stoerspiel-web
```

## HTTPS ist nötig
Kamera (QR-Scan), Service Worker (offline, installieren), Wake Lock, Ordnerzugriff und Web Locks funktionieren im
Browser nur über HTTPS oder auf `localhost`. Über reines HTTP von einem anderen Gerät aus fehlen diese Funktionen.

## Daten
Übungen, Pläne und Wochenplan liegen im Browser-Speicher oder wahlweise in einem echten Ordner (Chromium am Desktop).
Protokoll und Einstellungen liegen immer im Browser-Speicher. Wer die Website-Daten löscht, löscht alles.
