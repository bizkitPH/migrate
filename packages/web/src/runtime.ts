export const standalone = false
export const logo = './mark.svg'
export const createWorker = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
