// Redraw the logo, app icons and social preview from the shared Migo sprite.
// Run after changing packages/core/src/migo.ts: node scripts/brand.mjs
import { execFileSync, spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { migo, markup } from '../packages/core/src/migo.ts'
const face = markup([migo.csv, migo.eyes, migo.pupils, migo.smile])
const full = markup([migo.legs, migo.hold]) + face
const svg = (box, body) =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
  box +
  '" shape-rendering="crispEdges">' +
  body +
  '</svg>'
const web = 'packages/web/public/'
writeFileSync(web + 'mark.svg', svg('3 0 33 33', face) + '\n')
const browser = await chromium.launch()
for (const [path, size] of [
  [web + 'icon-192.png', 192],
  [web + 'icon-512.png', 512],
  [web + 'apple-touch-icon.png', 180],
  ['packages/extension/icon.png', 256],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  // Keep Migo inside the center circle that Android may crop to.
  await page.setContent('<body style="margin:0;background:#bfe5ff">' + svg('-10 -11 60 60', full))
  await page.screenshot({ path })
  await page.close()
}
execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', 'packages/web'])
const server = spawn(process.execPath, ['scripts/serve.mjs'], { env: { ...process.env, PORT: '0' } })
try {
  const url = await new Promise((done) =>
    server.stdout.once('data', (s) => done(String(s).match(/http:\S+/)[0])),
  )
  const page = await browser.newPage({ viewport: { width: 1280, height: 640 } })
  await page.goto(url)
  await page.getByText('Available offline').waitFor({ state: 'attached' })
  await page.waitForTimeout(2500)
  await page.screenshot({ path: 'docs/social-preview.png' })
} finally {
  server.kill()
  await browser.close()
}
