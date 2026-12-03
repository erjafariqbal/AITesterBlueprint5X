// Google Drive access with the drive.file scope: the app can only see files it created.
// The access token lives in memory only and is never written to storage.
const SCOPE = 'https://www.googleapis.com/auth/drive.file'
const FOLDER_NAME = 'Job_Tracker_Resumes'
const BACKUP_NAME = 'job-tracker-data.json'
const FILES = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'
const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim()

export const hasClientId = /\.apps\.googleusercontent\.com$/.test(CLIENT_ID) && !CLIENT_ID.startsWith('your-client-id')
export const FOLDER_PATH = `My Drive / ${FOLDER_NAME}`

let token = null
let expiresAt = 0
let gisPromise = null

export class NeedsAuth extends Error {
  constructor(message = 'Your Google session expired. Reconnect Google Drive.') {
    super(message)
    this.name = 'NeedsAuth'
  }
}

export const isConnected = () => !!token && Date.now() < expiresAt - 60_000

// Loads Google Identity Services ahead of time, so the sign-in pop-up opens straight from the click.
export function preload() {
  if (!hasClientId) return Promise.resolve()
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  gisPromise ||= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = resolve
    script.onerror = () => {
      gisPromise = null
      script.remove()
      reject(new Error('Could not load Google sign-in. Check your internet connection.'))
    }
    document.head.appendChild(script)
  })
  return gisPromise
}

export async function connect() {
  if (!hasClientId) throw new Error('Google Drive is not set up: add VITE_GOOGLE_CLIENT_ID to .env.local and restart the dev server.')
  await preload()
  const oauth2 = window.google.accounts.oauth2
  await new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (response) => {
        if (response.error) return reject(new Error(response.error_description || `Google sign-in failed: ${response.error}`))
        if (!oauth2.hasGrantedAllScopes(response, SCOPE)) return reject(new Error('Google Drive access was not granted.'))
        token = response.access_token
        expiresAt = Date.now() + Number(response.expires_in || 3600) * 1000
        resolve()
      },
      error_callback: (err) => reject(new Error(
        err?.type === 'popup_closed' ? 'The Google sign-in window was closed.'
          : err?.type === 'popup_failed_to_open' ? 'The browser blocked the Google sign-in pop-up. Allow pop-ups for this site and try again.'
          : err?.message || 'Google sign-in failed.',
      )),
    })
    client.requestAccessToken()
  })
}

export function disconnect() {
  if (token && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(token, () => {})
  token = null
  expiresAt = 0
}

async function api(url, options = {}) {
  if (!isConnected()) {
    token = null
    throw new NeedsAuth()
  }
  const res = await fetch(url, { ...options, headers: { Authorization: `Bearer ${token}`, ...options.headers } })
  if (res.status === 401) {
    token = null
    throw new NeedsAuth()
  }
  if (!res.ok) {
    let message = `Google Drive error (${res.status})`
    try { message = (await res.json()).error?.message || message } catch { /* not JSON */ }
    const err = new Error(message)
    err.status = res.status
    throw err
  }
  return res
}

const quote = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")

async function findFile(query) {
  const res = await api(`${FILES}?q=${encodeURIComponent(query)}&spaces=drive&pageSize=1&fields=files(id,name)`)
  return (await res.json()).files?.[0] || null
}

function multipart(metadata, blob) {
  const boundary = `jt-${crypto.randomUUID()}`
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
    `--${boundary}\r\nContent-Type: ${blob.type || 'application/octet-stream'}\r\n\r\n`,
    blob,
    `\r\n--${boundary}--`,
  ])
  return { headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body }
}

// Finds or creates the Job_Tracker_Resumes folder and returns its ID.
export async function ensureFolder(savedId) {
  if (savedId) {
    try {
      const file = await (await api(`${FILES}/${encodeURIComponent(savedId)}?fields=id,trashed`)).json()
      if (!file.trashed) return file.id
    } catch (err) {
      if (err instanceof NeedsAuth) throw err
    }
  }
  const found = await findFile(`name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`)
  if (found) return found.id
  const res = await api(`${FILES}?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
  })
  return (await res.json()).id
}

export async function uploadFile(folderId, file) {
  const { headers, body } = multipart({ name: file.name, parents: [folderId] }, file)
  const res = await api(`${UPLOAD}?uploadType=multipart&fields=id,name,mimeType,size,webViewLink`, { method: 'POST', headers, body })
  return res.json()
}

export async function deleteFile(fileId) {
  try {
    await api(`${FILES}/${encodeURIComponent(fileId)}`, { method: 'DELETE' })
  } catch (err) {
    if (err.status !== 404) throw err // already gone is fine
  }
}

export async function backup(folderId, data) {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
  const existing = await findFile(`name='${BACKUP_NAME}' and '${quote(folderId)}' in parents and trashed=false`)
  if (existing) {
    await api(`${UPLOAD}/${existing.id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: blob })
  } else {
    const { headers, body } = multipart({ name: BACKUP_NAME, parents: [folderId], mimeType: 'application/json' }, blob)
    await api(`${UPLOAD}?uploadType=multipart&fields=id`, { method: 'POST', headers, body })
  }
}

export async function readBackup(folderId) {
  const file = await findFile(`name='${BACKUP_NAME}' and '${quote(folderId)}' in parents and trashed=false`)
  if (!file) return null
  return (await api(`${FILES}/${file.id}?alt=media`)).json()
}
