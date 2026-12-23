import { strToU8, zipSync } from 'fflate'
import { credit, developedBy, validateMapping, stress, validateSeed } from '@migrate/core'
import type { Mapping, Repro } from '@migrate/core'
import license from '../../../LICENSE?raw'
import notice from '../../../NOTICE?raw'
import help from '../../../docs/how-to-use.md?raw'
const sources = import.meta.glob<string>('../../core/src/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
})
export function portable(m: Mapping, repro?: Repro, strict = false, safe = true, seed = 42) {
  validateMapping(m)
  validateSeed(seed)
  const candidate =
    repro?.mapping.from === m.from &&
    m.fields.some(
      (f) => f.source === repro.assertion.source && (repro.assertion.rule !== 'scale' || f.scale),
    )
      ? repro
      : stress(m, seed).cases.find((c) => c.repro)?.repro
  const files: Record<string, Uint8Array> = {}
  for (const [path, text] of Object.entries(sources)) files[path.split('/').pop()!] = strToU8(text)
  files['LICENSE'] = strToU8(license)
  files['NOTICE'] = strToU8(notice)
  files['HELP.md'] = strToU8(help)
  files['mapping.json'] = strToU8(JSON.stringify(m, null, 2))
  if (candidate) files['case.repro.json'] = strToU8(JSON.stringify(candidate, null, 2))
  files['converter.ts'] =
    strToU8(`// Migrate · ${developedBy} · ${credit.license}. Keep this notice and the LICENSE file.
import {readFileSync,statSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {decode,limits,maxSize,readMapping,serializeParts,importSource,parse,prepare,collect,numberNote,mappedNumberWarning} from './index.ts'
export const mapping=readMapping(readFileSync(new URL('./mapping.json',import.meta.url),'utf8'))
// Large results are easier to write in parts than as one string.
export function convertParts(input:string,autoRepair=true,onRepair?:(n:number)=>void,onWarning?:(message:string)=>void){
  const {data,repair}=autoRepair
    ? importSource(input,mapping.from,mapping.delimiter)
    : {data:parse(input,mapping.from,mapping.delimiter),repair:undefined}
  if(repair)onRepair?.(repair.groups.reduce((n,g)=>n+(g.enabled?g.count:0),0))
  if(onWarning && !autoRepair && mapping.from==='json'){
    const note=numberNote(input)
    if(note)onWarning(note.count+' '+note.example+' Enable repairs and map the affected fields as Text in both directions.')
  }
  const report=collect(prepare(data,mapping,'check',${strict}),0)
  if(!report.passed)throw new Error(report.findings.slice(0,100).map(f=>
    'Row '+f.row+' · '+mapping.fields[f.field].source+' · '+f.message+' · '+f.expected).join('\\n'))
  if(onWarning){
    const warning=mappedNumberWarning(data,mapping,report)
    if(warning)onWarning(warning)
  }
  return serializeParts(report.converted,mapping,${safe})
}
export const convert=(input:string,onWarning?:(message:string)=>void)=>[...convertParts(input,true,undefined,onWarning)].join('')
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const file=process.argv[2]
  if(!file||file==='--help'||file==='-h'){
    console.log('Run node converter.ts input.${m.from} to print converted ${m.to.toUpperCase()}. Use --strict-input after the path to disable automatic repairs. Run npm test for regression checks. See HELP.md.\\n${developedBy}')
    if(!file)process.exitCode=2
  }else try{
    const info=statSync(file)
    if(!info.isFile()||info.size>limits.bytes)throw new Error('Expected a file up to '+maxSize+'.')
    if(process.argv.length>4 || (process.argv[3] && process.argv[3]!=='--strict-input'))throw new Error('Unknown option. Run node converter.ts --help.')
    const parts=convertParts(decode(readFileSync(file)),process.argv[3]!=='--strict-input',
      n=>console.error('Source corrections: '+n),message=>console.error('Note: '+message))
    for(const part of parts)process.stdout.write(part)
  }catch(e){
    console.error('Conversion stopped. '+(e as Error).message)
    process.exitCode=1
  }
}
`)
  files['converter.test.ts'] = strToU8(`import {readFileSync,existsSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {replay,readRepro,stress} from './index.ts'
import {mapping} from './converter.ts'
test('synthetic migration rules',()=>{
  const report=stress(mapping,${seed})
  assert.ok(report.passed,report.findings.map(f=>f.message).join('\\n'))
})
const file=new URL('./case.repro.json',import.meta.url)
if(existsSync(file))test('saved regression',()=>{
  const report=replay(readRepro(readFileSync(file,'utf8')),mapping)
  assert.ok(report.passed,report.findings.map(f=>f.message).join('\\n'))
})
`)
  files['package.json'] = strToU8(
    JSON.stringify({
      name: 'portable-migrate',
      private: true,
      type: 'module',
      scripts: { test: 'node --test converter.test.ts' },
    }),
  )
  files['README.md'] = strToU8(
    '# Migrate\n\n' +
      developedBy +
      '\n\nNode 24+. Run `node converter.ts input.' +
      m.from +
      '` and `npm test`. Tests intentionally fail on unresolved findings. Edit mapping.json to fix them. No dependency installation required. See HELP.md.\n\n' +
      'Warnings go to stderr. Use --strict-input to skip repairs. A numeric mapping can remove trailing zeros even after repair. To keep them, enable repairs and map those fields as Text in both directions. When importing the module, pass a warning handler as the second argument to convert or the fourth argument to convertParts.\n\n' +
      'Strict mode is ' +
      (strict ? 'on' : 'off') +
      '. Stress seed is ' +
      seed +
      '. ' +
      (m.to === 'csv'
        ? 'Spreadsheet-safe CSV is ' + (safe ? 'on.' : 'off. Only use raw CSV with trusted consumers.')
        : ''),
  )
  return new Blob([new Uint8Array(zipSync(files))], { type: 'application/zip' })
}
