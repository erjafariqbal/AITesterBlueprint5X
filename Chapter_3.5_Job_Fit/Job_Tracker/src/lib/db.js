import { openDB } from 'idb'

const dbPromise = openDB('job-tracker', 2, {
  upgrade(db) {
    if (!db.objectStoreNames.contains('jobs')) db.createObjectStore('jobs', { keyPath: 'id' })
    if (!db.objectStoreNames.contains('resumes')) db.createObjectStore('resumes', { keyPath: 'id' })
    if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings')
  },
})

export async function loadAll() {
  const db = await dbPromise
  const [jobs, resumes, keys, values] = await Promise.all([
    db.getAll('jobs'), db.getAll('resumes'), db.getAllKeys('settings'), db.getAll('settings'),
  ])
  return { jobs, resumes, settings: Object.fromEntries(keys.map((k, i) => [k, values[i]])) }
}

export const putJob = async (job) => (await dbPromise).put('jobs', job)
export const removeJob = async (id) => (await dbPromise).delete('jobs', id)
export const putResume = async (resume) => (await dbPromise).put('resumes', resume)
export const removeResume = async (id) => (await dbPromise).delete('resumes', id)
export const setSetting = async (key, value) => (await dbPromise).put('settings', value, key)

// Writes many records in one transaction: all of them are saved, or none are.
export async function writeAll({ jobs, resumes }, { replace = false } = {}) {
  const tx = (await dbPromise).transaction(['jobs', 'resumes'], 'readwrite')
  const jobStore = tx.objectStore('jobs')
  const resumeStore = tx.objectStore('resumes')
  const ops = replace ? [jobStore.clear(), resumeStore.clear()] : []
  ops.push(...jobs.map((j) => jobStore.put(j)), ...resumes.map((r) => resumeStore.put(r)))
  await Promise.all([...ops, tx.done])
}
