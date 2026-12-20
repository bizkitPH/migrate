import { build } from 'vite'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const hash = (text) => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'"
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

// Use the same entry point as the website. Vite embeds the Web Worker, fonts and images.
export async function standaloneHtml(files) {
  const root = resolve('packages/web')
  const result = await build({
    root,
    configFile: false,
    publicDir: false,
    mode: 'standalone',
    logLevel: 'error',
    resolve: {
      alias: [
        { find: './runtime.ts', replacement: resolve(root, 'src/offline.ts').replaceAll('\\', '/') },
      ],
    },
    // Chromium refuses to start a module worker from a page opened as a local file.
    worker: { format: 'iife' },
    build: {
      write: false,
      cssCodeSplit: false,
      assetsInlineLimit: 16 * 1024 * 1024,
      rollupOptions: { input: resolve(root, 'src/main.tsx'), output: { inlineDynamicImports: true } },
    },
  })
  const js = result.output.find((f) => f.type === 'chunk')
  const sheet = result.output.find((f) => f.type === 'asset' && f.fileName.endsWith('.css'))
  assert.ok(js && sheet && result.output.length === 2, 'Standalone build contains an external asset')
  assert.equal(js.imports.length + js.dynamicImports.length, 0)
  const script = js.code.replaceAll('\r\n', '\n').replace(/<\/script/gi, '<\\/script')
  const css = String(sheet.source).replaceAll('\r\n', '\n')
  assert.doesNotMatch(css, /<\/style/i)
  const policy =
    "default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; connect-src 'none'; worker-src blob: data:; img-src data:; font-src data:; script-src " +
    hash(script) +
    '; style-src ' +
    hash(css)
  const notices = Object.entries(files)
    .filter(([k]) => /^(LICENSE|NOTICE).*\.txt$/.test(k))
    .map(([k, b]) => k + '\n' + b.toString('utf8'))
    .join('\n\n')
  const icon = readFileSync(resolve(root, 'public/mark.svg')).toString('base64')
  return (
    '<!DOCTYPE html>\n<html lang="en"><head><meta charset="UTF-8">' +
    '<meta http-equiv="Content-Security-Policy" content="' +
    policy +
    '">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' +
    '<meta name="theme-color" content="#f4f4f6"><meta name="author" content="John Syte Tiopes">' +
    '<link rel="icon" href="data:image/svg+xml;base64,' +
    icon +
    '">' +
    '<title>Migrate — Offline workspace</title><style>' +
    css +
    '</style></head><body>' +
    '<div id="root"></div><noscript>Open this file in a browser with JavaScript enabled to run Migrate.</noscript>' +
    '<template id="licenses"><pre>' +
    escape(notices) +
    '</pre></template>' +
    '<script type="module">' +
    script +
    '</script></body></html>'
  )
}
