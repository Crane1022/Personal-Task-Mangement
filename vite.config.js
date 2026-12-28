import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL, pathToFileURL } from 'node:url'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Local only (npm run dev): serves api/*.js like Vercel does, so desktop pop-ups and prayer times work without deploying.
// Server values come from .env.local; the service key can be a file outside the repo (TMS_SERVICE_ACCOUNT_FILE).
function localApi() {
  return {
    name: 'local-api',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '')
      for (const k of ['TMS_SERVICE_ACCOUNT']) if (env[k] && !process.env[k]) process.env[k] = env[k]
      const keyFile = env.TMS_SERVICE_ACCOUNT_FILE && resolve(env.TMS_SERVICE_ACCOUNT_FILE)
      if (!process.env.TMS_SERVICE_ACCOUNT && keyFile && existsSync(keyFile)) process.env.TMS_SERVICE_ACCOUNT = readFileSync(keyFile, 'utf8')

      server.middlewares.use(async (req, res, next) => {
        const m = /^\/api\/(send-push|prayer-times)(\?|$)/.exec(req.url || '')
        if (!m) return next()
        let raw = ''
        for await (const chunk of req) raw += chunk
        try { req.body = raw ? JSON.parse(raw) : {} } catch { req.body = raw }
        req.query = Object.fromEntries(new URL(req.url, 'http://localhost').searchParams)
        res.status = (code) => { res.statusCode = code; return res }
        res.json = (data) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)) }
        const { default: handler } = await import(pathToFileURL(resolve(`api/${m[1]}.js`)).href)
        await handler(req, res)
      })
    },
  }
}

export default defineConfig({
  plugins: [vue(), localApi()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5174 },
  // Firebase comes from the CDN (src/firebase/sdk.js), so keep those URLs out of the bundle
  build: { rollupOptions: { external: [/^https:\/\/www\.gstatic\.com\/firebasejs\//] } },
})