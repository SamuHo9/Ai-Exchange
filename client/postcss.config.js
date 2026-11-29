import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const here = fileURLToPath(new URL('.', import.meta.url))
export default { plugins: { tailwindcss: { config: resolve(here, 'tailwind.config.js') }, autoprefixer: {} } }
