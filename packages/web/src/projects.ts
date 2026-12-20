import { check, validateMapping, validateRepro, validateSeed } from '@migrate/core'
import type { Mapping, Repro, Format } from '@migrate/core'

export interface Source {
  name: string
  format: Format
  text: string
  delimiter: string
}
export interface Project {
  id: string
  revision: number
  title: string
  saved: number
  mapping: Mapping
  seed: number
  strict: boolean
  cases: Repro[]
  source?: Source
}
export type Entry = Pick<Project, 'id' | 'revision' | 'saved' | 'title'> & {
  fields: number
  format: Format
  hasSource: boolean
}

// randomUUID is missing when a phone opens the app over plain HTTP on a local network.
export function createId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}
function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('migrate-projects', 1)
    request.onupgradeneeded = () => {
      for (const name of ['entries', 'projects'])
        request.result.createObjectStore(name, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Close other Migrate tabs and retry.'))
  })
}
async function transaction<T>(
  write: boolean,
  op: (tx: IDBTransaction, done: (value: T) => void, fail: (message: string) => void) => void,
) {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(['entries', 'projects'], write ? 'readwrite' : 'readonly')
      let value: T
      tx.oncomplete = () => resolve(value)
      tx.onabort = () => reject(tx.error ?? new Error('Local storage unavailable'))
      op(
        tx,
        (result) => {
          value = result
        },
        (message) => {
          reject(new Error(message))
          tx.abort()
        },
      )
    })
  } finally {
    db.close()
  }
}
export function listProjects() {
  return transaction<Entry[]>(false, (tx, done) => {
    const request = tx.objectStore('entries').getAll()
    request.onsuccess = () => done(request.result.sort((a, b) => b.saved - a.saved))
  })
}
export async function readProject(id: string) {
  const project = await transaction<Project>(false, (tx, done) => {
    const request = tx.objectStore('projects').get(id)
    request.onsuccess = () => done(request.result)
  })
  check(project, 'Project no longer exists. Refresh the workspace.')
  validateMapping(project.mapping)
  validateSeed(project.seed)
  for (const r of project.cases) validateRepro(r)
  if (project.source)
    check(
      typeof project.source.text === 'string' && project.source.format === project.mapping.from,
      'Invalid saved source',
    )
  return project
}
// Compare and write within one transaction so two tabs cannot overwrite each other's edits.
export function commit(id: string, revision: number, next?: Project) {
  return transaction<void>(true, (tx, done, fail) => {
    const entries = tx.objectStore('entries'),
      projects = tx.objectStore('projects')
    const request = entries.get(id)
    request.onsuccess = () => {
      if ((request.result?.revision ?? 0) !== revision) {
        fail('This project changed in another tab. Save a copy or reopen the latest version.')
        return
      }
      if (next) {
        const entry: Entry = {
          id,
          revision: next.revision,
          saved: next.saved,
          title: next.title,
          fields: next.mapping.fields.length,
          format: next.mapping.from,
          hasSource: !!next.source,
        }
        entries.put(entry)
        projects.put(next)
      } else {
        entries.delete(id)
        projects.delete(id)
      }
      done()
    }
  })
}
