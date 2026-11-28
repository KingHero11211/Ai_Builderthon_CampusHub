import { defineConfig, loadEnv } from 'vite'
import { mkdirSync, copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import organizers from './src/data/organizers.json'
import opportunities from './src/data/opportunities.json'
import demos from './src/data/demo-opportunities.json'

import { createStudentAuth } from './server/student-auth.mjs'
import { createApi } from './server/api.mjs'

export default defineConfig(({mode}) => ({
  server: { strictPort: true, fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.campus-sync/**', '**/*.sqlite*'] } },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [tailwindcss(), {
    name: 'campus-sync-api',
    configureServer(server) {
      const env = {...loadEnv(mode, process.cwd(), ''), ...process.env}
      const api = createApi(env)
      server.middlewares.use(createStudentAuth(env).middleware)
      server.middlewares.use(api.middleware)
      server.httpServer?.once('close', () => api.close())
    },
    configurePreviewServer(server) {
      const env = {...loadEnv(mode, process.cwd(), ''), ...process.env}
      const api = createApi(env)
      server.middlewares.use(createStudentAuth(env).middleware)
      server.middlewares.use(api.middleware)
      server.httpServer?.once('close', () => api.close())
    },
  }, {
    name: 'static-deep-links',
    closeBundle() {
      const paths = [
        'student-login', 'campus-sync', 'calendar', 'organizers', 'archive', 'demo', ...demos.map(item => 'demo/' + item.id),
        ...organizers.map(item => 'organizers/' + item.id),
        ...opportunities.filter(item => !('demo' in item && item.demo)).map(item => 'events/' + item.id),
      ]
      for (const path of paths) {
        mkdirSync('dist/' + path, { recursive: true })
        copyFileSync('dist/index.html', 'dist/' + path + '/index.html')
      }
      copyFileSync('dist/index.html', 'dist/404.html')
    },
  }],
}))
