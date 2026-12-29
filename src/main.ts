// SPDX-License-Identifier: GPL-3.0-or-later
import { createApp } from 'vue'
import App from './App.vue'
import { createStoerspiel, provideApp } from './app/app'
import { createAppRouter } from './router'
import './styles/theme.css'

async function main() {
  const app = await createStoerspiel()
  provideApp(app)
  const { router, navigator } = createAppRouter()
  createApp(App, { navigator }).use(router).mount('#app')
  await router.isReady()

  // Files can be dropped into the window and opened with the installed app (SPEC 11.4).
  window.addEventListener('dragover', (event) => {
    if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
  })
  window.addEventListener('drop', (event) => {
    const file = event.dataTransfer?.files[0]
    if (!file) return
    event.preventDefault()
    void app.imports.offerFile(file)
  })
  const launch = (window as Window & {
    launchQueue?: { setConsumer(consumer: (params: { files: FileSystemFileHandle[] }) => void): void }
  }).launchQueue
  launch?.setConsumer(({ files }) => {
    if (files[0]) void files[0].getFile().then((file) => app.imports.offerFile(file))
  })

  window.addEventListener('beforeunload', (event) => {
    if (navigator.dirty) event.preventDefault()
  })

  await app.start()
  // Files may have changed from outside, and the day too (SPEC 5.1, 6.0).
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void app.refresh()
  })
  window.addEventListener('focus', () => void app.refresh())

  if (import.meta.env.PROD && 'serviceWorker' in window.navigator) {
    void window.navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
  }
}

void main()
