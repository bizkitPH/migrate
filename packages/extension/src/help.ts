import { art, developedBy } from '@migrate/core'

const escape = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const inline = (s: string) =>
  escape(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
const block = (text: string) =>
  text.startsWith('> ')
    ? '<p class="tip">' + inline(text.slice(2)) + '</p>'
    : text.startsWith('1. ')
      ? '<ol>' +
        text
          .split('\n')
          .map((line) => '<li>' + inline(line.replace(/^\d+\. /, '')) + '</li>')
          .join('') +
        '</ol>'
      : '<p>' + inline(text) + '</p>'
// A script-free page in the editor's own colors, with Migo drawn from the shared sprite.
export function helpPage(guide: string, nonce: string) {
  const [, ...topics] = guide.replaceAll('\r', '').split(/^## /m)
  const { migo, markup, size } = art
  const sprite =
    '<svg viewBox="0 0 ' +
    size.width +
    ' ' +
    size.height +
    '" shape-rendering="crispEdges" aria-hidden="true">' +
    markup([migo.legs]) +
    '<g class="upper">' +
    markup([migo.hold, migo.csv]) +
    '<g class="sight">' +
    markup([migo.eyes, migo.pupils]) +
    '</g><g class="blink">' +
    markup([migo.lids]) +
    '</g>' +
    markup([migo.smile]) +
    '</g></svg>'
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'">
<title>How to use Migrate</title>
<style nonce="${nonce}">
body{max-width:780px;margin:auto;padding:24px;font:14px/1.6 var(--vscode-font-family);color:var(--vscode-foreground)}
header{display:flex;align-items:center;gap:20px;margin-bottom:26px}
header svg{width:120px;height:114px;flex:none;padding:14px 18px 10px;background:#fff}
h1{font-size:28px;line-height:1.15;margin:0 0 6px}
header p{margin:0;color:var(--vscode-descriptionForeground)}
details{--edge:var(--vscode-editorWidget-background);background:var(--edge);margin:16px 4px;box-shadow:0 -4px var(--edge),0 4px var(--edge),-4px 0 var(--edge),4px 0 var(--edge)}
summary{cursor:pointer;font-size:16px;font-weight:600;padding:8px 12px}
summary:focus-visible{outline:2px solid var(--vscode-focusBorder)}
.body{padding:0 16px 8px}li{margin:8px 0;padding-left:4px}
li::marker{font-weight:700}
code{font-family:var(--vscode-editor-font-family);background:var(--vscode-textCodeBlock-background);color:inherit;padding:1px 4px}
.tip{border:2px solid #1d5fe0;padding:8px 12px}
footer{margin-top:26px;color:var(--vscode-descriptionForeground)}
.upper{animation:breathe 1.5s steps(2,jump-none) infinite alternate}
.blink{visibility:hidden;animation:blink 4.6s step-end infinite}.sight{animation:wink 4.6s step-end infinite}
@keyframes breathe{to{transform:translateY(1px)}}
@keyframes blink{94%{visibility:visible}}@keyframes wink{94%{visibility:hidden}}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}
</style></head><body>
<header>${sprite}<div><h1>How to use Migrate</h1><p>Open a topic below. Everything here works offline.</p></div></header>
${topics
  .map((topic, i) => {
    const [title, ...text] = topic.trim().split('\n\n')
    return (
      '<details' +
      (i ? '' : ' open') +
      '><summary>' +
      escape(title) +
      '</summary><div class="body">' +
      text.map(block).join('') +
      '</div></details>'
    )
  })
  .join('\n')}
<footer>${developedBy} · MIT License</footer>
</body></html>`
}
