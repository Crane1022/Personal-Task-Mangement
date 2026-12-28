import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, updateProfile, sendEmailVerification, reload,
} from '@/firebase/sdk'
import { auth } from '@/firebase/config'
import { loadProfile, createProfile, subscribeProfile } from '@/services/userService'
import { ensureHome } from '@/services/workspaceService'
import { ROLES } from '@/utils/constants'

// Anyone can create an account with an email and password. The email must be confirmed before the app opens; then the
// person's profile, their own workspace and their Main board are made (firestore.rules allow it only for a confirmed email).
export const useAuthStore = defineStore('auth', () => {
  const user = ref(null) // Firebase Auth user, once the email is confirmed and the profile is ready
  const profile = ref(null) // users/{uid} document
  const pendingEmail = ref('') // signed in, but this email is not confirmed yet
  let initPromise = null
  let stopProfile = null

  // The site's owner (role set by hand in the Firebase console). Only manages Festive events: it gives NO access to
  // anybody's workspaces or tasks.
  const isAdmin = computed(() => profile.value?.role === ROLES.ADMIN)

  // One at a time: signing in also triggers onAuthStateChanged, and two runs together would both try to make the profile
  let queue = Promise.resolve()
  const setUser = () => (queue = queue.catch(() => {}).then(apply))

  async function apply() {
    const u = auth.currentUser
    if (u && u.uid === user.value?.uid) return
    stopProfile?.(); stopProfile = null
    pendingEmail.value = u && !u.emailVerified ? u.email : ''
    if (!u || !u.emailVerified) { user.value = null; profile.value = null; return }
    let p = await loadProfile(u)
    if (!p) { await createProfile(u); p = await loadProfile(u) }
    await ensureHome(u.uid, p?.name)
    if (auth.currentUser?.uid !== u.uid) return // signed out meanwhile
    profile.value = p // profile first, so pages never see a user without one
    user.value = u
    stopProfile = subscribeProfile(u.uid, (next) => { if (next) profile.value = next })
  }

  // Resolves once we know whether somebody is signed in (used by the router guard)
  function init() {
    initPromise ||= new Promise((resolve) => onAuthStateChanged(auth, () => {
      setUser().catch((e) => console.error('Could not open the account:', e)).finally(resolve)
    }))
    return initPromise
  }

  async function login(email, password) {
    await signInWithEmailAndPassword(auth, email, password)
    await setUser()
  }

  async function signUp(name, email, password) {
    const { user: u } = await createUserWithEmailAndPassword(auth, email, password)
    await updateProfile(u, { displayName: name })
    await setUser()
    await sendEmailVerification(u)
  }

  const resendVerification = () => sendEmailVerification(auth.currentUser)

  // After the person clicked the link in the email. Returns false when it is not confirmed yet.
  async function checkVerified() {
    const u = auth.currentUser
    if (!u) return false
    await reload(u)
    if (!u.emailVerified) return false
    await u.getIdToken(true) // the database reads "confirmed" from this token
    await setUser()
    return true
  }

  const logout = async () => { await signOut(auth); await setUser() }

  return { user, profile, pendingEmail, isAdmin, init, login, signUp, resendVerification, checkVerified, logout }
})
