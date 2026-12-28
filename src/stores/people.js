import { defineStore } from 'pinia'
import { ref } from 'vue'
import { subscribeProfile } from '@/services/userService'

// The people this person works with: themselves and the members of their workspaces, one live profile each.
// There is no list of everybody on the site (firestore.rules refuse one).
export const usePeopleStore = defineStore('people', () => {
  const users = ref({}) // uid -> profile
  const stops = new Map()

  function follow(ids) {
    const want = new Set(ids)
    for (const [id, stop] of stops) {
      if (want.has(id)) continue
      stop(); stops.delete(id)
      const next = { ...users.value }; delete next[id]; users.value = next
    }
    for (const id of want) {
      if (!stops.has(id)) stops.set(id, subscribeProfile(id, (u) => { if (u) users.value = { ...users.value, [id]: u } }))
    }
  }
  return { users, follow }
})
