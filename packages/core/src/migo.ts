// Migo, the mascot of Migrate: one file that travels between CSV and JSON. Original artwork, part of the MIT-licensed source.
// Each character is one pixel and names a color. A dot is transparent.
export const colors: Record<string, string> = {
  k: '#17171a',
  f: '#4a4a53',
  d: '#33333a',
  l: '#9a9aa4',
  c: '#efeff1',
  p: '#ffb3c1',
  q: '#d9456a',
  e: '#d9201f',
  m: '#a01312',
  w: '#ffffff',
  b: '#9a9aa4',
  g: '#12a567',
  h: '#7fe3b4',
  s: '#bfe9d3',
  t: '#dedee3',
  i: '#ffc61a',
  j: '#f09a12',
  u: '#1d5fe0',
  x: '#123f9e',
  // Leaves and wood
  y: '#1f7d3f',
  z: '#38a653',
  o: '#7a4b2a',
  // Sky and grass
  a: '#bfe5ff',
  r: '#55bd5c',
}
export interface Sprite {
  y: number
  rows: string[]
}
export const size = { width: 40, height: 38, page: 31 }
export const migo = {
  legs: {
    y: 32,
    rows: [
      '..............kk........kk',
      '..............kk........kk',
      '............kkkkk......kkkkk',
      '...........kmmmmk......kmmmmk',
      '...........kkkkkk......kkkkkk',
    ],
  },
  hold: {
    y: 20,
    rows: [
      '......kk........................kk',
      '....kkkk........................kkkk',
      '....kk............................kk',
      '...kkk............................kk',
      '...kk..............................kk',
      '...kk..............................kk',
      '..kkkk.............................kk',
      '.k....k',
      '.k....k',
      'kkkkkkkkk',
      'kuuuuuuuk',
      'kuuuuuuuk',
      'kkkkwkkkk',
      'kuuuuuuuk',
      'kxxxxxxxk',
      'kkkkkkkkk',
    ],
  },
  up: {
    y: 10,
    rows: [
      '....kk............................kk',
      '.kk.kk............................kk.kk',
      '.kk.kk............................kk.kk',
      '.kk.kk............................kk.kk',
      '...kk..............................kk',
      '...kk..............................kk',
      '...kk..............................kk',
      '...kkk............................kkk',
      '....kk............................kk',
      '....kkkk........................kkkk',
      '......kk........................kk',
    ],
  },
  csv: {
    y: 1,
    rows: [
      '.........kkkkkkkkkkkkkkk',
      '........khhhhhhhhhhhhhhkk',
      '.......kgggggggggggggggkhk',
      '.......kgggggggggggggggkhhk',
      '.......kgggggggggggggggkhhhk',
      '.......kgggggggggggggggkhhhhk',
      '.......kwwwwwwwwwwwwwwwkhhhhhk',
      '.......kwwwwwwwwwwwwwwwkhhhhhhk',
      '.......kwwwwwwwwwwwwwwwkgggggggk',
      '.......kwwwwwwwwwwwwwwwkkkkkkkkkk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwsssssssssssssssssssssstk',
      '.......kwwwwwwwwswwwwwwswwwwwwttk',
      '.......kwwwwwwwwswwwwwwswwwwwwttk',
      '.......kwsssssssssssssssssssssstk',
      '.......kwtttttttsttttttsttttttttk',
      '........kttttttttttttttttttttttk',
      '.........kkkkkkkkkkkkkkkkkkkkkk',
    ],
  },
  json: {
    y: 1,
    rows: [
      '.........kkkkkkkkkkkkkkk',
      '........kaaaaaaaaaaaaaakk',
      '.......kuuuuuuuuuuuuuuukak',
      '.......kuuuuuuuuuuuuuuukaak',
      '.......kuuuuuuuuuuuuuuukaaak',
      '.......kuuuuuuuuuuuuuuukaaaak',
      '.......kwwwwwwwwwwwwwwwkaaaaak',
      '.......kwwwwwwwwwwwwwwwkaaaaaak',
      '.......kwwwwwwwwwwwwwwwkuuuuuuuk',
      '.......kwwwwwwwwwwwwwwwkkkkkkkkkk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwwwwwwwwwwwwwwwwwwwwwttk',
      '.......kwwuuwwwwwwwwwwwwwwwwuuttk',
      '.......kwwuwwwwwwwwwwwwwwwwwwuttk',
      '.......kwuwwwwwwuuwuuwuuwwwwwwutk',
      '.......kwwuwwwwwwwwwwwwwwwwwwuttk',
      '.......kwtuuttttttttttttttttuuttk',
      '........kttttttttttttttttttttttk',
      '.........kkkkkkkkkkkkkkkkkkkkkk',
    ],
  },
  eyes: {
    y: 9,
    rows: [
      '............kkkkk......kkkkk',
      '...........kiiiiik....kiiiiik',
      '..........kiiiiiiik..kiiiiiiik',
      '.........kiiiiiiiiikkiiiiiiiiik',
      '.........kiiiiiiiiikkiiiiiiiiik',
      '.........kiiiiiiiiikkiiiiiiiiik',
      '.........kiiiiiiiiikkiiiiiiiiik',
      '.........kjiiiiiiijkkjiiiiiiijk',
      '..........kjjiiijjk..kjjiiijjk',
      '...........kjjjjjk....kjjjjjk',
      '............kkkkk......kkkkk',
    ],
  },
  pupils: {
    y: 12,
    rows: [
      '............wwkkk......wwkkk',
      '............wwkkk......wwkkk',
      '............kkkkk......kkkkk',
      '............kkkkk......kkkkk',
      '............kkkwk......kkkwk',
    ],
  },
  lids: { y: 15, rows: ['..........k.......k..k.......k', '...........kkkkkkk....kkkkkkk'] },
  happy: {
    y: 13,
    rows: [
      '............kkkkk......kkkkk',
      '...........k.....k....k.....k',
      '...........k.....k....k.....k',
      '..........k.......k..k.......k',
      '..........k.......k..k.......k',
      '',
      '.........ppp................ppp',
      '.........ppp................ppp',
    ],
  },
  smile: { y: 21, rows: ['.................k....k', '..................kkkk'] },
  open: {
    y: 20,
    rows: [
      '................kkkkkkkk',
      '................kqwwwwqk',
      '................kqqqqqqk',
      '.................kkkkkk',
    ],
  },
  worry: {
    y: 8,
    rows: [
      '.............................b',
      '.............................bb',
      '.............................wb',
      '.............................bb',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '..................kkkk',
      '.................k....k',
    ],
  },
} satisfies Record<string, Sprite>
export type Part = keyof typeof migo
// Plants on the hills of the start page
export const plants = {
  tree: {
    y: 0,
    rows: [
      '....zzzzz',
      '..zzzzzzzzz',
      '.zzzzzzzzzyy',
      '.zzzzzzzzyyy',
      'zzzzzzzzzyyyy',
      'zzzzzzyzzyyyy',
      'zzzzzzzyyyyyy',
      '.zzzyzzyyyyy',
      '.yzzzyyyyyyy',
      '..yyyyyyyyy',
      '....yoooy',
      '.....ooo',
      '.....ooo',
      '.....ooo',
      '.....ooo',
    ],
  },
  pine: {
    y: 0,
    rows: [
      '....zy',
      '....zy',
      '...zzyy',
      '...zzyy',
      '..zzzyyy',
      '....zy',
      '..zzzyyy',
      '.zzzzyyyy',
      '...zzyy',
      '..zzzyyy',
      '.zzzzyyyy',
      'zzzzzyyyyy',
      '....oo',
      '....oo',
      '....oo',
    ],
  },
  flower: {
    y: 0,
    rows: ['.ee', 'eiie', 'eiie', '.ee', '..y', '..y'],
  },
} satisfies Record<string, Sprite>
export const icons = {
  cell: {
    y: 0,
    rows: [
      '.kkkkkkkkkk',
      'khhhhhhhhhhk',
      'kggggggggggk',
      'kwwwwswwwwwk',
      'kwwwwswwwwwk',
      'kssssssssssk',
      'kwwwwswwwwwk',
      'kwwwwswwwwwk',
      'kssssssssssk',
      'kwwwwswwwwwk',
      'kwwwwswwwwwk',
      '.kkkkkkkkkk',
    ],
  },
  brace: {
    y: 0,
    rows: [
      '.kkkkkkkkkk',
      'kaaaaaaaaaak',
      'kuuuuuuuuuuk',
      'kuuwwuuwwuuk',
      'kuuwuuuuwuuk',
      'kuwuuuuuuwuk',
      'kuwwuuuuwwuk',
      'kuuwuuuuwuuk',
      'kuuwwuuwwuuk',
      'kuuuuuuuuuuk',
      'kxxxxxxxxxxk',
      '.kkkkkkkkkk',
    ],
  },
  map: {
    y: 1,
    rows: [
      'kkkkk......eeeee',
      'kkkkkkk..eeeeeee',
      'kkkkkkk..eeeeeee',
      'ddddd..ke..mmmmm',
      '.......ke',
      '........k',
      '........k',
      '........k',
      '.......e.kk',
      'kkkkk..e.kkeeeee',
      'kkkkkee....eeeee',
      'kkkkkee....eeeee',
      'ddddd......mmmmm',
    ],
  },
  loop: {
    y: 1,
    rows: [
      '..........ww',
      '..........www',
      '...wwwwwwwwwww',
      '...wwwwwwwwwww',
      '.ww.......www',
      '.ww.......ww',
      '.ww..........ii',
      '.ww..........ii',
      '....ii.......ii',
      '...iii.......ii',
      '..iiiiiiiiiii',
      '..iiiiiiiiiii',
      '...iii',
      '....ii',
    ],
  },
  flask: {
    y: 0,
    rows: [
      '....llllllll',
      '....llllllll',
      '.....l....l',
      '.....l..w.l',
      '.....l....l',
      '.....l....l',
      '....l..w...l',
      '...l........l',
      '...l........l',
      '..l.iiiiiiii.l',
      '..liiwwiiiiiil',
      '.liwiiiiiwiiiil',
      '.liiiiiwiiiiiil',
      '.ljjjjjjjjjjjjl',
      '..llllllllllll',
      '..llllllllllll',
    ],
  },
  disk: {
    y: 0,
    rows: [
      'mmmwwwwwwwwwmm',
      'meewwwwwkkwweee',
      'meewwwwwkkwweeee',
      'meewwwwwkkwweeee',
      'meewwwwwwwwweeee',
      'meeeeeeeeeeeeeee',
      'meeeeeeeeeeeeeee',
      'meeeeeeeeeeeeeee',
      'meecccccccccceee',
      'meecccccccccceee',
      'meeceeeeeeeeceee',
      'meecccccccccceee',
      'meeceeeeeeeeceee',
      'meecccccccccceee',
      'meeceeeeecccceee',
      'meecccccccccceee',
    ],
  },
  box: {
    y: 0,
    rows: [
      '......eeee',
      '......eeee',
      '......eeee',
      '......eeee',
      '......eeee',
      '....eeeeeeee',
      '....eeeeeeee',
      '.....eeeeee',
      'fff...eeee...fff',
      'fff....ee....fff',
      'kkk..........kkk',
      'kkk..........kkk',
      'kkkffffffffffkkk',
      'kkkkkkkkkkkkkkkk',
      'kkkkkkkkkkkkkkkk',
      'kkkkkkkkkkkkkkkk',
    ],
  },
} satisfies Record<string, Sprite>
export type Icon = keyof typeof icons
// Merge equal neighbors so every color needs one short path.
export function outline({ y, rows }: Sprite) {
  const paths: Record<string, string> = {}
  rows.forEach((row, i) => {
    for (const run of row.matchAll(/([^.])\1*/g)) {
      const width = run[0].length
      paths[run[1]] =
        (paths[run[1]] ?? '') + 'M' + run.index + ' ' + (y + i) + 'h' + width + 'v1h-' + width + 'z'
    }
  })
  return Object.entries(paths).map(([key, d]) => ({ fill: colors[key], d }))
}
export function markup(sprites: Sprite[]) {
  return sprites
    .flatMap(outline)
    .map(({ fill, d }) => '<path fill="' + fill + '" d="' + d + '"/>')
    .join('')
}
// Migo for the terminal: the same pixels drawn with ASCII characters beside a list of facts, all in one
// slanted rainbow. The page is made of ones and zeros.
const fills: Record<string, string> = {
  s: '=',
  g: '%',
  h: '+',
  i: '@',
  j: '@',
  u: '$',
  x: '$',
  e: 'M',
  m: 'M',
}
// Give the same value for the same place, so every run prints the same picture.
function noise(x: number, y: number) {
  let n = Math.imul(x * 374761393 + y * 668265263, 1274126177)
  n ^= n >>> 13
  return ((Math.imul(n, 1103515245) >>> 8) % 997) / 997
}
function portrait() {
  const pixels = Array.from({ length: size.height + 2 }, () => Array<string>(size.width).fill('.'))
  for (const part of ['legs', 'hold', 'csv', 'eyes', 'pupils', 'smile'] as const)
    migo[part].rows.forEach((row, y) => {
      for (const [x, c] of [...row].entries())
        // Leave the pupils open, so the eyes stay clear among the characters.
        if (c !== '.') pixels[migo[part].y + y][x] = part === 'pupils' && c === 'k' ? ' ' : c
    })
  return Array.from({ length: size.height / 2 }, (_, y) =>
    pixels[y * 2]
      .map((top, x) => {
        const bottom = pixels[y * 2 + 1][x],
          pair = [top, bottom]
        const accent = pair.find((c) => c === 'e' || c === 'm')
        if (accent) return fills[accent]
        // A line through half of the character sits at its top or bottom edge.
        if (pair.includes('k')) return top !== 'k' ? '_' : bottom !== 'k' ? '"' : '#'
        const c = pair.find((c) => c === 'i' || c === 'j') ?? (top === '.' || top === ' ' ? bottom : top)
        return c === '.' || c === ' ' ? ' ' : (fills[c] ?? (noise(x, y) < 0.5 ? '0' : '1'))
      })
      .join(''),
  )
}
// The depth is the color depth in bits. Below 4 everything stays plain. A narrow window puts the facts
// below Migo, and one that cannot hold Migo gets no picture.
export function terminal(facts: [string, string][], depth = 8, columns = 100) {
  if (columns < size.width) return ''
  const paint = (c: string, x: number, y: number, bold: boolean) => {
    if (c === ' ' || depth < 4) return c
    // Purple in the top left corner, then blue, green and yellow, to red in the bottom right one.
    const turn = 1.14 - (x / 3 + y) / 44
    let code: string
    if (depth < 8) {
      // Six colors have to do. Mix neighbors at each border so the rainbow still flows.
      const hue = Math.floor((turn - 0.25) * 6 + 0.5 + (noise(x, y) - 0.5) * 0.6)
      code = String([91, 93, 92, 96, 94, 95][Math.max(0, Math.min(5, hue))])
    } else {
      const rgb = [0, 1, 2].map((i) => Math.sin((turn - i / 3) * 2 * Math.PI) * 127 + 128)
      code =
        depth < 24
          ? '38;5;' + rgb.reduce((sum, v, i) => sum + Math.round(v / 51) * 6 ** (2 - i), 16)
          : '38;2;' + rgb.map(Math.round).join(';')
    }
    return '\x1b[' + (bold ? '1;' : '0;') + code + 'm' + c
  }
  const title = 'migo@migrate'
  const list: [string, string][] = [
    [title, ''],
    ['-'.repeat(title.length), ''],
    ...facts.map(([name, value]): [string, string] => [name + ':', ' ' + value]),
  ]
  const art = portrait(),
    wide = Math.max(...list.map((item) => item.join('').length)),
    beside = columns > size.width + 3 + wide,
    left = beside ? size.width + 3 : 2,
    top = beside ? 2 : art.length + 1
  const lines: string[] = []
  for (let y = 0; y < (beside ? art.length : top + list.length + 3); y++) {
    let line = ''
    if (y < art.length)
      line = [...(beside ? art[y].padEnd(left) : art[y].trimEnd())]
        .map((c, x) => paint(c, x, y, false))
        .join('')
    else line = ' '.repeat(left)
    const item = list[y - top]
    if (item)
      line += [...item.join('')].map((c, i) => paint(c, left + i, y, i < item[0].length)).join('')
    // The eight colors of the terminal, normal and bright.
    const row = y - top - list.length - 1
    if (depth >= 4 && (row === 0 || row === 1))
      for (let n = 0; n < 8; n++) line += '\x1b[0;' + (row ? 100 + n : 40 + n) + 'm   '
    lines.push(line.trimEnd() + (depth < 4 ? '' : '\x1b[0m'))
  }
  return lines.join('\n').trimEnd()
}
