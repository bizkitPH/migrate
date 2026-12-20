// Standalone production host for the built static files. No request body is processed.
import { createServer } from 'node:http'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, extname } from 'node:path'
import { networkInterfaces } from 'node:os'
const here = fileURLToPath(new URL('.', import.meta.url))
const root = existsSync(join(here, 'index.html')) ? here : join(here, '../packages/web/dist')
const types = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
}
if (!existsSync(join(root, 'index.html'))) {
  console.error(
    'App files not found. Extract the entire web ZIP, or run npm run build in a source checkout.',
  )
  process.exit(1)
}
const files = new Map()
for (const key of [
  'index.html',
  'sw.js',
  'mark.svg',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
  ...readdirSync(join(root, 'assets')).map((s) => 'assets/' + s),
]) {
  const type = types[extname(key)]
  if (!type) continue
  const bytes = readFileSync(join(root, key))
  const tag = '"' + createHash('sha256').update(bytes).digest('hex') + '"'
  files.set('/' + key, { type, bytes, tag })
}
files.set('/', files.get('/index.html'))
const port = Number(process.env.PORT ?? 4173)
const host = process.env.HOST ?? '127.0.0.1'
const server = createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  )
  res.setHeader('Cache-Control', 'no-store')
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD' })
    res.end()
    return
  }
  const path = req.url.split('?')[0]
  if (path === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end('{"status":"ok"}')
    return
  }
  const file = files.get(path)
  if (!file) {
    res.writeHead(404)
    res.end()
    return
  }
  res.setHeader('Content-Type', file.type)
  res.setHeader(
    'Cache-Control',
    path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  )
  res.setHeader('ETag', file.tag)
  if (req.headers['if-none-match'] === file.tag) {
    res.writeHead(304)
    res.end()
    return
  }
  res.setHeader('Content-Length', file.bytes.length)
  res.end(req.method === 'HEAD' ? undefined : file.bytes)
})
server.on('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? 'Port ' +
          port +
          ' is in use. If Migrate is already running, open http://' +
          host +
          ':' +
          port +
          '/. Otherwise close the other program or set the PORT environment variable.'
      : 'Migrate could not start. ' + error.message,
  )
  process.exitCode = 1
})
server.listen(port, host, () => {
  const { port } = server.address()
  console.log('Migrate listening on http://' + (host === '0.0.0.0' ? '127.0.0.1' : host) + ':' + port)
  if (host !== '0.0.0.0') return
  const addresses = Object.values(networkInterfaces())
    .flat()
    .filter((item) => item.family === 'IPv4' && !item.internal)
  for (const { address } of addresses) console.log('On your phone, open http://' + address + ':' + port)
})
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close())
