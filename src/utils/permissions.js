// Who may do what on a board. These rules are enforced again, on the server, in firestore.rules.
export const WORKSPACE_ROLES = [
  { id: 'admin', name: 'Admin', hint: 'Manages the workspace, its members and boards' },
  { id: 'member', name: 'Member', hint: 'Creates and updates tasks' },
  { id: 'viewer', name: 'Viewer', hint: 'Can look, but not change anything' },
]
export const roleName = (id) => WORKSPACE_ROLES.find((r) => r.id === id)?.name ?? 'No access'

// The role a person has in a workspace. In a Super Private workspace EVERY member has the owner's powers (admin).
export const workspaceRoleFor = (workspace, uid) => {
  const stored = workspace?.members?.[uid]
  if (!stored) return 'none'
  return workspace.superPrivate ? 'admin' : stored
}

// The role on one board: a workspace admin is admin on every board of the workspace; anyone else gets the board's own
// role for them (if an admin set one), else their workspace role.
export function effectiveBoardRole({ workspaceRole, boardOverride }) {
  if (!workspaceRole || workspaceRole === 'none') return 'none'
  if (workspaceRole === 'admin') return 'admin'
  return boardOverride ?? workspaceRole
}

export const canEdit = (role) => role === 'admin' || role === 'member'
export const canManage = (role) => role === 'admin'

// Every workspace must keep at least one admin
export function leavesAnAdmin(members, uid, newRole) {
  const next = { ...members }
  if (newRole) next[uid] = newRole; else delete next[uid]
  return Object.values(next).includes('admin')
}
