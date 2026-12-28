<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { Leaf, MailCheck } from 'lucide-vue-next'
import { sendPasswordResetEmail } from '@/firebase/sdk'
import { auth as firebaseAuth } from '@/firebase/config'
import { useAuthStore } from '@/stores/auth'
import { APP_NAME } from '@/utils/constants'
import PasswordInput from '@/components/PasswordInput.vue'
import CatPeek from '@/components/CatPeek.vue'

// Sign in, create an account, reset a password, and "confirm your email" (shown while the signed-in email is not confirmed).
const auth = useAuthStore()
const router = useRouter()
const mode = ref('signin') // 'signin' | 'signup' | 'reset'
const view = computed(() => (auth.pendingEmail ? 'verify' : mode.value))
const form = ref({ name: '', email: '', password: '', again: '' })
const busy = ref('')
const error = ref('')
const note = ref('')

const TEXT = {
  signin: { title: 'Sign in', button: 'Sign in' },
  signup: { title: 'Create your account', button: 'Create account' },
  reset: { title: 'Reset your password', button: 'Email me a reset link' },
}
const friendly = (e) => ({
  'auth/invalid-credential': 'Email or password is incorrect.',
  'auth/user-not-found': 'Email or password is incorrect.',
  'auth/wrong-password': 'Email or password is incorrect.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/email-already-in-use': 'This email already has an account. Sign in, or reset the password.',
  'auth/weak-password': 'Choose a stronger password.',
  'auth/password-does-not-meet-requirements': 'Choose a stronger password.',
  'auth/user-disabled': 'This account has been switched off.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/operation-not-allowed': 'Email sign-in is not switched on for this site yet.',
}[e.code] ?? 'Something went wrong. Please try again.')

function go(next) { mode.value = next; error.value = ''; note.value = '' }

async function run(kind, fn) {
  if (busy.value) return
  busy.value = kind; error.value = ''; note.value = ''
  try { await fn() } catch (e) { console.error(e); error.value = friendly(e) } finally { busy.value = '' }
}
const enter = () => { if (auth.user) router.push('/') }

function submit() {
  const f = form.value
  const email = f.email.trim()
  if (view.value === 'signin') return run('submit', async () => { await auth.login(email, f.password); enter() })
  if (view.value === 'reset') {
    return run('submit', async () => {
      try { await sendPasswordResetEmail(firebaseAuth, email) } catch (e) { if (e.code !== 'auth/user-not-found') throw e }
      note.value = 'If this email has an account, a reset link is on its way. Check your spam folder too.'
    })
  }
  if (!f.name.trim()) { error.value = 'Enter your name.'; return }
  if (f.password.length < 8) { error.value = 'Use at least 8 characters for the password.'; return }
  if (f.password !== f.again) { error.value = 'The two passwords are not the same.'; return }
  return run('submit', () => auth.signUp(f.name.trim(), email, f.password))
}
const confirmed = () => run('check', async () => {
  if (await auth.checkVerified()) enter()
  else error.value = 'Not confirmed yet. Open the link in the email first, then try again.'
})
const resend = () => run('resend', async () => { await auth.resendVerification(); note.value = 'A new email is on its way.' })
const leave = () => run('leave', async () => { await auth.logout(); go('signin') })
</script>

<template>
  <div class="grid min-h-[100dvh] place-items-center p-4">
    <form class="relative mt-8 w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-card" @submit.prevent="view === 'verify' ? confirmed() : submit()">
      <CatPeek variant="orange" />
      <div class="mb-5 flex items-center gap-2">
        <div class="grid h-9 w-9 place-items-center rounded-lg bg-accent font-extrabold text-on-primary"><Leaf class="h-5 w-5" /></div>
        <h1 class="text-lg font-extrabold">{{ APP_NAME }}</h1>
      </div>

      <template v-if="view === 'verify'">
        <h2 class="flex items-center gap-2 text-base font-bold"><MailCheck class="h-5 w-5 text-accent" />Confirm your email</h2>
        <p class="mt-1 break-words text-sm text-muted">We sent a link to <b class="text-ink">{{ auth.pendingEmail }}</b>. Open it, then come back here. It may be in your spam folder.</p>
      </template>
      <template v-else>
        <h2 class="text-base font-bold">{{ TEXT[view].title }}</h2>
        <div class="mt-4 space-y-3">
          <div v-if="view === 'signup'"><label class="label" for="name">Name</label><input id="name" v-model="form.name" class="input" maxlength="60" autocomplete="name" required /></div>
          <div><label class="label" for="email">Email</label><input id="email" v-model="form.email" type="email" class="input" autocomplete="email" required /></div>
          <div v-if="view !== 'reset'"><label class="label" for="pw">Password</label><PasswordInput id="pw" v-model="form.password" :autocomplete="view === 'signup' ? 'new-password' : 'current-password'" required /></div>
          <div v-if="view === 'signup'"><label class="label" for="pw2">Password again</label><PasswordInput id="pw2" v-model="form.again" autocomplete="new-password" required /></div>
        </div>
      </template>

      <p v-if="error" class="mt-3 text-sm font-semibold text-red-600" role="alert">{{ error }}</p>
      <p v-if="note" class="mt-3 text-sm font-semibold text-accent" role="status">{{ note }}</p>

      <template v-if="view === 'verify'">
        <button v-busy="busy === 'check'" class="btn-primary mt-5 w-full">{{ busy === 'check' ? 'Checking…' : 'I have confirmed it' }}</button>
        <div class="mt-3 flex justify-between text-sm font-semibold text-accent">
          <button type="button" class="hover:underline" :disabled="!!busy" @click="resend">Send it again</button>
          <button type="button" class="hover:underline" :disabled="!!busy" @click="leave">Use another email</button>
        </div>
      </template>
      <template v-else>
        <button v-busy="busy === 'submit'" class="btn-primary mt-5 w-full">{{ busy === 'submit' ? 'Please wait…' : TEXT[view].button }}</button>
        <div class="mt-3 flex justify-between text-sm font-semibold text-accent">
          <button v-if="view !== 'signin'" type="button" class="hover:underline" @click="go('signin')">Back to sign in</button>
          <template v-else>
            <button type="button" class="hover:underline" @click="go('signup')">Create an account</button>
            <button type="button" class="hover:underline" @click="go('reset')">Forgot password?</button>
          </template>
        </div>
      </template>
    </form>
  </div>
</template>
