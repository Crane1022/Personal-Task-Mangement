import {
  initializeApp, getAuth, connectAuthEmulator, getFirestore, initializeFirestore, connectFirestoreEmulator,
  persistentLocalCache, persistentMultipleTabManager,
} from '@/firebase/sdk'

// `npm run dev:emulator` runs everything on this computer, with no Firebase project and no real data
const emulator = import.meta.env.DEV && import.meta.env.VITE_USE_EMULATOR === '1'

// All values come from environment variables (see .env.example). Nothing is hardcoded.
export const app = initializeApp(emulator ? { apiKey: 'demo', projectId: 'demo-tms' } : {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
})

export const auth = getAuth(app)
// Offline mode: tasks already seen are kept on this device (in every open tab), so the app opens with weak or no signal;
// changes made offline are sent as soon as the connection is back. A browser that cannot keep the copy (private browsing,
// very old browsers) simply works online only.
function openDb() {
  try { return initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }) }
  catch (e) { console.warn('Offline copy not available here:', e.message); return getFirestore(app) }
}
export const db = openDb()

if (emulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}
