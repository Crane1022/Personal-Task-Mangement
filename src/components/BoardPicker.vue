<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { useWorkspaceStore } from '@/stores/workspace'
import { useAuthStore } from '@/stores/auth'

// Chooses which board the Kanban, List, My Tasks and Dashboard pages show.
// On the Kanban page the choice goes into the address: the Main board is /board, any other board is /b/<id>.
// So "Kanban Board" in the sidebar always comes back to the Main board, and a refresh keeps the board you picked.
const ui = useUiStore()
const route = useRoute()
const router = useRouter()
const ws = useWorkspaceStore()
const mainId = computed(() => useAuthStore().user?.uid) // my own Main board; "main" stands for it in the address
const current = computed(() => (ui.activeBoardId === 'main' ? mainId.value : ui.activeBoardId))
const groups = computed(() => ws.workspaces
  .filter((w) => !w.archived) // an archived workspace is hidden here too, like in the sidebar
  .map((w) => ({ ws: w, boards: (ws.boards[w.id] ?? []).filter((b) => !b.archived) }))
  .filter((g) => g.boards.length))
function choose(id) {
  if (id === mainId.value) id = 'main'
  if (route.name === 'board' || route.name === 'board-by-id') router.push(id === 'main' ? '/board' : `/b/${id}`)
  else ui.setActiveBoard(id)
}
// is the open board one of the options above? If not (e.g. its workspace was archived), keep a "This board" entry
const known = computed(() => groups.value.some((g) => g.boards.some((b) => b.id === current.value)))
</script>

<template>
  <select class="input w-52 py-1" :value="current" aria-label="Board" @change="choose($event.target.value)">
    <option v-if="!known" :value="current">This board</option>
    <optgroup v-for="g in groups" :key="g.ws.id" :label="g.ws.name">
      <option v-for="b in g.boards" :key="b.id" :value="b.id">{{ b.name }}{{ b.id === mainId ? ' (all my workspaces)' : '' }}</option>
    </optgroup>
  </select>
</template>
