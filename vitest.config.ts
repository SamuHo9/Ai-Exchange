  

 import { defineConfig } from 'vitest/config'
 import { resolve } from 'node:path'
 import { fileURLToPath } from 'node:url'

  

 const here = fileURLToPath(new URL('.', import.meta.url))

  

 // Tests must never touch the real local demo database.
 process.env.DATABASE_PATH = resolve(here, `tests/.tmp-test-${process.pid}.sqlite`)

  

 export default defineConfig({
   test: {
     include: ['tests/**/*.test.ts'],
     environment: 'node',
     testTimeout: 20000,
     hookTimeout: 20000,
     fileParallelism: false,
   },
 })

  

  
