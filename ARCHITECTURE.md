<!-- SPDX-License-Identifier: GPL-3.0-or-later -->

Desktop-Layout (SPEC 11.5): nur CSS, über die Variante `desk:` (ab 1200 × 480 px) und Container Queries (`@3xl:` = ab 48 rem
Breite der Seite). `App.vue` kennt dieselbe Grenze nur für Seitenleiste, Listenbreite und `inert`.
# Aufbau der Web-App

| Ordner | Inhalt |
|---|---|
| `src/core` | reines TypeScript (SPEC 4–6), ohne Vue und DOM |
| `src/ui` | Komponenten des Design Systems, Overlays, Snackbar |
| `src/app` | Speicher, Dienste, Navigation, Seiten (`pages/`) |
| `src/App.vue` | Shell: Tabs, Seitenstapel, breite Fenster, Überlagerungen |

Alles, was aus dem Speicher kommt, läuft durch den `SafeImporter`. Es gibt kein `<RouterView>`.

## Zugriff: `useApp()` (`app/app.ts`)
Reaktiv: `ref`/`computed` mit `.value`, `settings.values` direkt. `today.value` ist der heutige Tag (für „Heute“).

### `library` (`library/service.ts`)
- `state`: `{status:'loading'|'failed'} | {status:'ready', library}`
- `library`, `exercises`, `plans`, `exercisesById` (computed). `library.value` hat `exercises`, `plans`, `schedule` als
  `LibraryFile` (`valid | invalid | unreadable`) für fehlerhafte Dateien.
- `refresh()`, `exercise(id)`, `plan(id)`, `currentId(kind, id)` (nach Umbenennen), `plansUsing(id)`, `daysOf(planId)`
- `saveExercise(exercise, original | null): Promise<{result:'saved'|'idTaken'|'failed', id}>`
- `savePlan(plan, original | null, hands: Map<exerciseId, Handedness>)`, Ergebnis ebenso
- `saveSchedule(schedule, replaceInvalid?): Promise<'saved'|'refused'|'failed'>`
- `copyExercise(id, suffix): Promise<boolean>`, `deleteExercise(id)`, `deletePlan(id)`: `Promise<boolean>`.
  Löschen zeigt selbst „Rückgängig“ und schließt die offene Seite. Rückfragen stellt die Seite.

Vor dem Speichern validieren (`core/editing`), mit `takenIds`/`takenNames` aus `library/library.ts`.

### Übrige
- `settings.values`, `settings.update(partial)`: `appearance`, `language`, `countdownOn`, `countdownSeconds`, `warning`,
  `keepScreenOn`, `sounds`, … `countdownOf(values)` aus `settings.ts`.
- `leftHanded.of(planId): Map<exerciseId, Handedness>`, `set`, `replace`
- `history.state` (`loading | ready{entries} | failed`), `load()`, `import(entries): Promise<number | null>`,
  `edit(uuid, partner?, note?)`, `uuids()`; Löschen: `deleteTraining(history, uuid)` aus `history/actions.ts`
- `result` (Formular nach dem Training): `result.result` (`{status:'waiting', entry}`), `save({partner, note})`
  → `saved | invalid{errors} | failed`, `discard()`
- `training`: `view` (`RunView | null`), `interrupted` (`ResumeInfo | null`, für Heute), `resumeInterrupted()`,
  `endInterrupted()`, `pause()`, `resume()`, `skip()`, `restart()`, `stop()`, `setLeftHanded(exerciseId, hands)`,
  `preview(tone, style)`. Starten: `useNavigation().startTraining(planId)` direkt im Klick.
- `imports`: `view` (`ImportView | null`), `offer(source, ImportResult)`, `offerFile(file)`, `addExamples()`,
  `choose(itemKey, resolution)`, `confirm()`, `close()`. Scan: `offer({type:'qr', parts}, result)`, dann Seite schließen.
- `dataFolder`: `state`, `supported`, `choiceFailed`, `choose()` (im Klick), `useBrowser()`, `folderStore()`.
  Danach `useApp().refresh()`.

### Ohne `useApp`
- `history/backup.ts`: `exportLog(entries, dataFolder.folderStore(), day, overwrite, download)`,
  `importableFiles(store)`, `readBackup(store, name)`, `readLogFile(file)`, `previewCounts(file, uuids)`
- `sharing.ts`: `shareDocument(bundle | exercise): Promise<boolean>` (im Klick), `download`
- `wakeLock.ts`: `useWakeLock(() => true)` (QR-Anzeige)

## Seiten und Routen
| Pfad | Name | Props | Datei in `app/pages` |
|---|---|---|---|
| `/` | today | – | Today.vue |
| `/library` | library | – | Library.vue |
| `/log` | log | – | Log.vue |
| `/settings` | settings | – | Settings.vue |
| `/exercises/new`, `/exercises/:id` | exercise-new, exercise | `id?` | ExerciseEditor.vue |
| `/plans/new`, `/plans/:id` | plan-new, plan | `id?` | PlanEditor.vue |
| `/plans/:id/preview` | plan-preview | `id` | PlanPreview.vue |
| `/schedule` | schedule | – | ScheduleEditor.vue |
| `/share/plan/:id`, `/share/exercise/:id` | share-plan, share-exercise | `kind`, `id` | QrShare.vue |
| `/scan` | scan | – | Scan.vue |
| `/log/:uuid` | log-entry | `uuid` | LogEntry.vue |

Ohne Adresse, vom Zustand gesteuert: Import.vue (`imports.view`), Run.vue (`training.view`), Result.vue
(`result.result`). BackupSheet.vue binden Log und Einstellungen selbst ein (`:open`, `@close`).

## Was eine Seite wissen muss (`app/navigation/page.ts`, nur in `setup`)
- Die Shell scrollt: Die Wurzel der Seite steht in einem Container mit `h-full overflow-y-auto`. Für feste Kopf- oder
  Fußteile `flex h-full flex-col` und ein eigener scrollender Bereich.
- `useNavigation()`: `openExercise(id)`, `newExercise()`, `openPlan(id)`, `newPlan()`, `previewPlan(id)`,
  `sharePlan(id)`, `shareExercise(id)`, `openSchedule()`, `scan()`, `openLogEntry(uuid)`, `showToday()`,
  `startTraining(id)`. Seiten öffnen nur hierüber, nicht mit `router.push`.
- `usePage()`: `close({force?})`, `isTop`. „Zurück“ ruft `close()`.
- `useBottomBar()`: wenn die Seite eine `BottomBar` hat (Abstand der Meldungen).
- Ungespeicherte Änderungen:
```ts
const page = usePage()
useUnsavedGuard(
  () => { if (!dirty.value) return true; asking.value = true; return false }, // „Zurück“, Tab, andere Zeile
  () => dirty.value,                                                          // Browser-Tab schließen
)
// „Verwerfen“ und nach dem Speichern:
page.close({ force: true })
```
  `leave` darf auch eine innere Ansicht (Diagramm-Builder) schließen und `false` liefern.
  Sheets und Dialoge schließt „Zurück“ selbst (`ui/overlays.ts`).

## Verhalten der Shell
- Verlauf: Von Heute aus ist ein Tab ein Eintrag, zwischen den anderen Tabs wird ersetzt. „Zurück“ führt zu Heute.
- Ab 840 × 480 px stehen bei Bibliothek und Protokoll Liste (420 px) und Seite nebeneinander.
- Wartet ein Ergebnis oder läuft ein Training, liegt dessen Ansicht über allem.

## Offline
`vite.config.ts` schreibt beim Build `dist/sw.js` mit allen Dateien. Eine neue Version wird erst aktiv, wenn keine Seite
der alten mehr offen ist. Die CSP steht im Build in `index.html` und im `Caddyfile`.
