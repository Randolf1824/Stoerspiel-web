// SPDX-License-Identifier: GPL-3.0-or-later
// Applies the chosen theme and language before the first paint (SPEC 6.10). A file, because the Content Security
// Policy allows no inline script. The keys are those of src/app/settings.ts.
try {
  const theme = localStorage.getItem('stoerspiel.theme')
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.dataset.theme = theme
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
      meta.content = theme === 'dark' ? '#0b0b0b' : '#ededea'
    }
  }
  const language = localStorage.getItem('stoerspiel.language')
  if (language === 'de' || language === 'en') document.documentElement.lang = language
} catch {
  // Without storage the system decides.
}
