import { collection, doc, getDoc, setDoc, updateDoc, onSnapshot, serverTimestamp } from '@/firebase/sdk'
import { db } from '@/firebase/config'
import { ROLES } from '@/utils/constants'

const row = (snap) => (snap.exists() ? { id: snap.id, ...snap.data() } : null)
export const emailKey = (email) => String(email ?? '').trim().toLowerCase()

export const loadProfile = async (firebaseUser) => row(await getDoc(doc(db, 'users', firebaseUser.uid)))

// Made by the person's own browser the first time they open the app with a confirmed email (firestore.rules check every field).
// emails/{email} lets somebody who already knows the exact address invite them; it cannot be listed.
export async function createProfile(u) {
  const name = (u.displayName || u.email.split('@')[0]).trim().slice(0, 60)
  await setDoc(doc(db, 'emails', emailKey(u.email)), { uid: u.uid })
  await setDoc(doc(db, 'users', u.uid), { name, email: u.email, role: ROLES.USER, createdAt: serverTimestamp() })
}

export const subscribeProfile = (uid, onData) => onSnapshot(doc(db, 'users', uid), (snap) => onData(row(snap)), () => {})

// The person with exactly this email, or null
export async function findUserByEmail(email) {
  const key = emailKey(email)
  if (!key || key.includes('/')) return null
  const hit = await getDoc(doc(db, 'emails', key))
  return hit.exists() ? loadProfile({ uid: hit.data().uid }) : null
}

// A person edits only displayName, photo, timezone and landingPage of their own profile (allow-list in firestore.rules)
export const updateOwnProfile = (uid, changes) => updateDoc(doc(db, 'users', uid), changes)

// Notification choices, private to the person (users/{uid}/settings/preferences)
const prefsRef = (uid) => doc(collection(db, 'users', uid, 'settings'), 'preferences')
export async function loadPreferences(uid) { return (await getDoc(prefsRef(uid))).data() ?? {} }
export const savePreferences = (uid, prefs) => setDoc(prefsRef(uid), prefs, { merge: true })
