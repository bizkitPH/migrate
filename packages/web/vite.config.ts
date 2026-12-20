import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('.', import.meta.url))
// The same policy that scripts/serve.mjs sends as a header, for static hosts that send none.
// Browsers ignore frame-ancestors in a page, so only the header has it.
const policy =
  "default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'"
export default defineConfig({
  base: './',
  build: { assetsInlineLimit: 0 },
  worker: { format: 'es' },
  plugins: [
    {
      name: 'content-policy',
      apply: 'build',
      transformIndexHtml: () => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
          injectTo: 'head-prepend',
        },
      ],
    },
    {
      name: 'offline-cache',
      apply: 'build',
      closeBundle() {
        const dir = resolve(root, 'dist')
        const assets = readdirSync(dir, { recursive: true, encoding: 'utf8' })
          .filter((p) => p !== 'sw.js' && !p.endsWith('assets'))
          .map((p) => p.replaceAll('\\', '/'))
        const hash = createHash('sha256')
        for (const asset of assets) hash.update(readFileSync(resolve(dir, asset)))
        const worker = readFileSync(resolve(root, 'src/sw.js'), 'utf8')
        hash.update(worker)
        writeFileSync(
          resolve(dir, 'sw.js'),
          worker
            .replace(/\/\*manifest\*\/\s*\[\]/, JSON.stringify(assets))
            .replace('BUILD_ID', hash.digest('hex').slice(0, 16)),
        )
      },
    },
  ],
})
