import { resolve } from 'node:path'
 import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))

export default {
 // Absolute globs so content scanning works no matter where Tailwind is invoked from.
 content: [resolve(here, 'index.html'), resolve(here, 'src/**/*.ts'), resolve(here, 'src/**/*.tsx')],
 theme: {
 extend: {
 colors: {
 // AI Exchange 2026 · FAST FORWARD semantic palette
 'ax-bg': '#050806',
 'ax-bg2': '#0B120D',
 'ax-surface': '#101813',
 'ax-surface2': '#162019',
 'ax-neon': '#63FF32',
 'ax-bright': '#8CFF43',
 'ax-deep': '#1A7F32',
 'ax-ink': '#FFFFFF',
 'ax-silver': '#C7D0C9',
 'ax-muted': '#859189',
 'ax-border': 'rgba(99,255,50,0.25)',
 'ax-danger': '#FF4D5A',
 'ax-warning': '#FFC857',
 // Legacy names kept for any residual usage
 navy: '#0B120D',
 ink: '#050806',
 sky: '#63FF32',
 violet: '#8CFF43',
 mint: '#1A7F32',
 gold: '#FFC857',
 },
 },
 },
 plugins: [],
 }
