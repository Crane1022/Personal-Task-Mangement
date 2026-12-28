// Shared by the /api functions (files starting with "_" are not deployed as functions).
// The database is reached with this project's own service key (env TMS_SERVICE_ACCOUNT), which never leaves the server.
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'

// ----- Firebase (created on first use, so importing this file never needs credentials) -----
let services = null
export function getServices() {
  if (services) return services
  if (!process.env.TMS_SERVICE_ACCOUNT) throw new Error('TMS_SERVICE_ACCOUNT is not set')
  const app = getApps()[0] || initializeApp({ credential: cert(JSON.parse(process.env.TMS_SERVICE_ACCOUNT)) })
  services = { auth: getAuth(app), db: getFirestore(app), messaging: getMessaging(app), FieldValue, Timestamp }
  return services
}
// Tests swap in fakes here
export const setServicesForTest = (s) => { services = s }

// An error with an HTTP status, turned into { error } by handle()
export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status }
}

// Only this site's own pages may call the functions
function sameSite(req) {
  try { return new URL(req.headers.origin).host === (req.headers['x-forwarded-host'] || req.headers.host) } catch { return false }
}

// Wraps a POST handler: checks the caller's site, then errors become JSON. `fn` returns the JSON reply.
export function handle(fn) {
  return async (req, res) => {
    if (!sameSite(req)) return res.status(403).json({ error: 'Origin not allowed' })
    if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' })
    try {
      res.status(200).json(await fn(req, res))
    } catch (e) {
      if (e instanceof HttpError) return res.status(e.status).json({ error: e.message })
      console.error(e)
      res.status(500).json({ error: 'Server error' })
    }
  }
}
