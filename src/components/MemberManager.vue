<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { UserPlus, X, Lock, LogOut } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import { useWorkspaceStore } from '@/stores/workspace'
import { usePeopleStore } from '@/stores/people'
import { findUserByEmail } from '@/services/userService'
import { friendlySentence } from '@/utils/errors'
import { WORKSPACE_ROLES } from '@/utils/permissions'
import { displayOf } from '@/utils/constants'
import UserAvatar from './UserAvatar.vue'
import ConfirmDialog from './ConfirmDialog.vue'

// People are invited by the exact email of their account. There is no list of everybody on the site to pick from.
const props = defineProps({ workspace: Object, canManage: Boolean })
const auth = useAuthStore()
const store = useWorkspaceStore()

const router = useRouter()
const people = usePeopleStore()

const members = computed(() => Object.entries(props.workspace.members ?? {})
  .map(([uid, role]) => ({ uid, role, user: people.users[uid] }))
  .sort((a, b) => (a.role === 'admin' ? 0 : 1) - (b.role === 'admin' ? 0 : 1) || displayOf(a.user).localeCompare(displayOf(b.user))))

const email = ref('')
const pickRole = ref('member')
const adding = ref(false)
const error = ref('')
async function add() {
  if (!email.value.trim() || adding.value) return
  adding.value = true; error.value = ''
  try {
    const u = await findUserByEmail(email.value)
    if (!u) error.value = 'No account uses this email yet. Ask them to create one first, then add them.'
    else if (u.id in (props.workspace.members ?? {})) error.value = `${displayOf(u)} is already a member.`
    else if (await store.addMembers(props.workspace, { [u.id]: pickRole.value })) email.value = ''
  } catch (e) { error.value = friendlySentence(e) } finally { adding.value = false }
}
const leaving = ref(false)
async function confirmLeave() { leaving.value = false; if (await store.leave(props.workspace)) router.push('/') }
const remove = ref(null)
async function confirmRemove() { await store.kick(props.workspace, remove.value.uid); remove.value = null }
</script>

<template>
  <section>
    <p v-if="workspace.superPrivate" class="mb-3 flex items-start gap-2 rounded-xl border border-line bg-surface p-3 text-sm text-muted"><Lock class="mt-0.5 h-4 w-4 shrink-0 text-accent" /><span><b class="text-ink">Shared control.</b> Everyone listed here has the owner's powers in this workspace. The owner always stays in.</span></p>
    <form v-if="canManage" class="rounded-2xl border border-line bg-surface p-4" @submit.prevent="add">
      <h3 class="flex items-center gap-2 text-sm font-extrabold"><UserPlus class="h-4 w-4 text-accent" />Add a member</h3>
      <p class="mt-1 text-xs text-muted">Type the email they use for their account here.</p>
      <div class="mt-3 flex flex-wrap items-end gap-2">
        <div class="min-w-[200px] flex-1"><label class="label" for="m-email">Email</label><input id="m-email" v-model="email" type="email" class="input" placeholder="name@example.com" required /></div>
        <div><label class="label" for="m-role">Role</label>
          <select id="m-role" v-model="pickRole" class="input w-32"><option v-for="r in WORKSPACE_ROLES" :key="r.id" :value="r.id">{{ r.name }}</option></select></div>
        <button v-busy="adding" class="btn-primary"><UserPlus class="h-4 w-4" />{{ adding ? 'Adding…' : 'Add' }}</button>
      </div>
      <p v-if="error" class="mt-2 text-sm font-semibold text-red-600" role="alert">{{ error }}</p>
    </form>

    <ul class="mt-4 space-y-1.5">
      <li v-for="m in members" :key="m.uid" class="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2">
        <UserAvatar :user="m.user" :size="34" />
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-bold">{{ displayOf(m.user) }}<span v-if="m.uid === auth.user.uid" class="ml-1.5 text-xs font-semibold text-muted">(you)</span><span v-if="m.uid === workspace.createdBy" class="ml-1.5 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-accent">Owner</span></p>
          <p class="truncate text-xs text-muted">{{ m.user?.email || '—' }}</p>
        </div>
        <select v-if="canManage && m.uid !== workspace.createdBy" :value="m.role" class="input w-32 py-1" :aria-label="`Role of ${displayOf(m.user)}`" @change="store.changeRole(workspace, m.uid, $event.target.value)">
          <option v-for="r in WORKSPACE_ROLES" :key="r.id" :value="r.id">{{ r.name }}</option>
        </select>
        <span v-else class="rounded-md bg-bg px-2 py-0.5 text-xs font-bold capitalize text-muted">{{ m.role }}</span>
        <button v-if="canManage && m.uid !== workspace.createdBy && m.uid !== auth.user.uid" class="rounded p-1 text-muted hover:bg-bg hover:text-red-600" :aria-label="`Remove ${displayOf(m.user)}`" @click="remove = m"><X class="h-4 w-4" /></button>
        <button v-if="m.uid === auth.user.uid && m.uid !== workspace.createdBy" class="btn-ghost py-1 text-red-600" @click="leaving = true"><LogOut class="h-4 w-4" />Leave</button>
      </li>
      <li v-if="!members.length" class="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">No members yet.</li>
    </ul>

    <ConfirmDialog v-if="remove" title="Remove this member?" :message="`${displayOf(remove.user)} will lose access to this workspace and all of its boards. Their tasks and comments stay.`" confirm-text="Remove" @cancel="remove = null" @confirm="confirmRemove" />
    <ConfirmDialog v-if="leaving" title="Leave this workspace?" message="You will no longer see its boards and tasks. To come back, an admin has to add you again." confirm-text="Leave" @cancel="leaving = false" @confirm="confirmLeave" />
  </section>
</template>
