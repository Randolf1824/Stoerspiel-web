<img align="left" width="80" height="80" src="public/icon.svg" alt="">

# Störspiel Web

Table tennis training with drills, plans and a timer, in the browser. Offline, no account.

**[Open the app](https://randolf1824.github.io/Stoerspiel-web/)**

[![pages](https://github.com/Randolf1824/Stoerspiel-web/actions/workflows/pages.yml/badge.svg)](https://github.com/Randolf1824/Stoerspiel-web/actions/workflows/pages.yml)
[![License: GPL v3+](https://img.shields.io/badge/license-GPL--3.0--or--later-blue.svg)](LICENSE)

![Library of drills](docs/screenshots/library.png)

## Features

- **Drills with diagrams** – arrows on the table show stroke and spin
- **Training plans** with a timer per drill, player switch and breaks
- **Weekly schedule** – today's plan starts with one tap
- **Sharing** of drills and plans by QR code or file
- **Training log** with export as JSON and CSV
- **Works offline** after the first load and can be installed like an app
- **Private** – no server, no account, nothing loaded from other hosts
- Layouts for phone, tablet and desktop, in English and German

The included example drills and plans are in German.

## Screenshots

| Plan preview | Drill editor |
|---|---|
| ![Plan preview](docs/screenshots/plan.png) | ![Drill editor](docs/screenshots/exercise.png) |

## Good to know

- **Your data stays in the browser.** Deleting the website data deletes everything. Chromium on the desktop can use a
  folder on your disk instead, for drills, plans and the schedule.
- **Keep the screen on during training.** A browser cannot guarantee timer and sounds on a locked phone or in a closed
  tab. For that, use the [Android app](https://github.com/Randolf1824/Stoerspiel-android). Both use the same file format.

## Development

Vue 3, TypeScript, Tailwind CSS and Vite. You need Node.js 24.

```bash
npm ci
npm run dev        # http://localhost:5173
npm test
npm run typecheck
npm run build      # into dist/
npm run preview    # the build, with service worker and Content Security Policy
```

## Self-hosting

```bash
docker build -t stoerspiel-web .
# behind a reverse proxy that handles HTTPS:
docker run -d -p 8080:80 stoerspiel-web
# or let Caddy get the certificate itself:
docker run -d -p 80:80 -p 443:443 -v caddy-data:/data -e SITE_ADDRESS=training.example.org stoerspiel-web
```

HTTPS (or `localhost`) is required: without it the camera, offline mode, installation, keeping the screen on and folder
access are not available.

To serve the app from a folder, set the path when building: `BASE_PATH=/training/ npm run build`.

## Contributing

Bug reports and ideas are welcome as [issues](https://github.com/Randolf1824/Stoerspiel-web/issues).

## License

[GPL-3.0-or-later](LICENSE), with an additional attribution requirement: see [NOTICE](NOTICE).
Third-party components and their licenses are listed there as well.
