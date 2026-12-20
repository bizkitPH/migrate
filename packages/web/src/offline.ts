// Used by the single-file build. No network or local server is needed.
import EmbeddedWorker from './worker.ts?worker&inline'
export { default as logo } from '../public/mark.svg?inline'
export const standalone = true
export const createWorker = () => new EmbeddedWorker()
