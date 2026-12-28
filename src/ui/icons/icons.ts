// SPDX-License-Identifier: GPL-3.0-or-later
// Every icon of the app (design system 0014): 24 px grid, stroke 1.6, currentColor. Start and pause are filled and
// drawn on a 16 px grid. The names of categories, play styles and rubbers are their ids in files.

export const LINE_ICONS = {
  select: 'M6 4l12 7-5.5 1.5L10 18z',
  arrow_tool: 'M5 19L19 5M11 5h8v8',
  bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  info: 'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18zM12 11v6M12 7.5v.01',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  stroke_tool: 'M3 7h18v10H3zM7 12h10',
  warmup: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6c1 2 2 2 2 2c1-2 0-5 1-7z',
  footwork:
    'M7 3c2 0 3 2 3 5s-1 5-3 5s-3-2-3-5s1-5 3-5zM5 16h4a2 2 0 0 1-4 0z' +
    'M17 7c2 0 3 2 3 5s-1 5-3 5s-3-2-3-5s1-5 3-5zM15 20h4a2 2 0 0 1-4 0z',
  technique:
    'M14 2.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13zM8 11.5L3.5 16a2 2 0 0 0 0 2.8l1.7 1.7a2 2 0 0 0 2.8 0L12.5 16z' +
    'M19 17a2 2 0 1 0 0 4a2 2 0 1 0 0-4z',
  serve_return: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
  attacker: 'M13 3L5 14h6l-1 7l8-11h-6z',
  defender: 'M12 3l8 3v6c0 5-4 8-8 9c-4-1-8-4-8-9V6z',
  disruptor: 'M3 15l4-7l5 10l5-12l4 8',
  allrounder: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16zM12 4v16M4 12h16',
  inverted: 'M3 19h18M3 9h18M5 9v6h3V9M10.5 9v6h3V9M16 9v6h3V9',
  short_pips: 'M3 19h18M3 16h18M6 16v-3M10 16v-3M14 16v-3M18 16v-3',
  medium_pips: 'M3 19h18M3 16h18M6 16v-7M10 16v-7M14 16v-7M18 16v-7',
  long_pips: 'M3 19h18M3 16h18M6 16V4M10 16V4M14 16V4M18 16V4',
  anti: 'M3 19h18M3 9h18v6H3zM7 15l4-6M13 15l4-6',
  check: 'M4 12.5L9 17.5L20 6.5',
  chevron: 'M9 5L16 12L9 19',
  grip: 'M9 6v.01M15 6v.01M9 12v.01M15 12v.01M9 18v.01M15 18v.01',
  pencil: 'M4 20l1-4L16.5 4.5l3 3L8 19zM14 7l3 3',
  share: 'M12 15V3M8 7l4-4 4 4M5 12v8h14v-8',
  chevron_left: 'M15 5l-7 7 7 7',
  chevron_right: 'M9 5l7 7-7 7',
  receive: 'M12 3v12M8 11l4 4 4-4M4 20h16',
  export: 'M12 4v11M8 11l4 4 4-4M5 20h14',
  import: 'M12 15V4M8 8l4-4 4 4M5 20h14',
  more: 'M12 5.5v.01M12 12v.01M12 18.5v.01',
  plus: 'M5 12h14M12 5v14',
  search: 'M11 18a7 7 0 1 0 0-14a7 7 0 1 0 0 14zM20 20l-4-4',
  filter: 'M4 6h16M7 12h10M10 18h4',
  close: 'M6 6l12 12M18 6L6 18',
  sort: 'M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4',
  today: 'M5 4H19V20H5ZM3.5 12H20.5',
  library: 'M6 3.5H16V17H6ZM8.5 20.5H19V7',
  log: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  settings: 'M4 8H20M4 16H20M14 5.5V10.5M9 13.5V18.5',
  skip: 'M6 5l9 7l-9 7zM18 5v14',
  restart: 'M18 5l-9 7l9 7zM6 5v14',
  warning: 'M12 4L21 20H3ZM12 10V14M12 17V17.1',
} as const

export const FILLED_ICONS = {
  play: 'M4 2.5v11l9-5.5z',
  pause: 'M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z',
} as const

export type IconName = keyof typeof LINE_ICONS | keyof typeof FILLED_ICONS
