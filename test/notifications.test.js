import test from 'node:test'
import assert from 'node:assert/strict'
import { buildNotification, canSeeTask, taskAudience, unreadCount, newestFirst, linkFor, popTag, newForPopUp } from '../src/utils/notifications.js'

const by = { id: 'u1', displayName: 'Ana' }

test('buildNotification only uses the keys firestore.rules allows', () => {
  const n = buildNotification('assigned', by, { task: { id: 't1', title: 'Fix it', boardId: 'main', workspaceId: 'w1' } })
  assert.deepEqual(Object.keys(n).sort(), ['boardId', 'body', 'byId', 'byName', 'read', 'taskId', 'title', 'type', 'workspaceId'])
  assert.equal(n.read, false)
  assert.equal(n.byId, 'u1')
  assert.equal(n.taskId, 't1')
  assert.match(n.title, /Ana assigned you a task/)
})

test('long text is clipped to the rule limits', () => {
  const n = buildNotification('comment', by, { task: { id: 't', title: 'x' }, body: 'y'.repeat(500) })
  assert.ok(n.body.length <= 200 && n.title.length <= 150)
})

test('a workspace notification links to the workspace, not a task', () => {
  const n = buildNotification('workspace_added', by, { workspace: { id: 'w9', name: 'Sales' } })
  assert.equal(n.workspaceId, 'w9'); assert.equal(n.taskId, ''); assert.equal(n.body, 'Sales')
})

test('taskAudience: assignees and creator, never the actor, never twice', () => {
  const t = { assignedTo: ['a', 'b', 'u1'], createdBy: 'a' }
  assert.deepEqual(taskAudience(t, 'u1'), ['a', 'b'])
  assert.deepEqual(taskAudience(t, 'u1', ['b']), ['a'], 'people already told (mentioned) are skipped')
  assert.deepEqual(taskAudience({ assignedTo: [] }, 'u1'), [])
})

test('canSeeTask: only members of the task\'s workspace', () => {
  const ws = { members: { m1: 'member' } }
  assert.equal(canSeeTask({ id: 'm1' }, ws), true)
  assert.equal(canSeeTask({ id: 'x', role: 'admin' }, ws), false, 'the site owner gets nothing from the role')
  assert.equal(canSeeTask({ id: 'm1' }, null), false)
  assert.equal(canSeeTask(undefined, ws), false)
})

test('unreadCount and newestFirst', () => {
  assert.equal(unreadCount([{ read: false }, { read: true }, {}]), 2)
  const list = newestFirst([{ id: 'a', createdAt: { seconds: 1 } }, { id: 'b', createdAt: { seconds: 5 } }, { id: 'c' }])
  assert.deepEqual(list.map((n) => n.id), ['c', 'b', 'a'], 'a just-written one (no server time yet) is newest')
})

test('linkFor and popTag match what the server uses for its pop-ups', async () => {
  const { linkFor: serverLink } = await import('../api/_lib/push.js')
  const samples = [{ taskId: 't 1', boardId: 'b1' }, { taskId: 't1' }, { type: 'mention', workspaceId: 'w1' }, { type: 'workspace_added', workspaceId: 'w1' }, { type: 'deadline_soon' }]
  for (const n of samples) assert.equal(linkFor(n), serverLink(n))
  assert.equal(popTag({ taskId: 't1' }), 'task-t1'); assert.equal(popTag({ workspaceId: 'w1' }), 'ws-w1'); assert.equal(popTag({ type: 'x' }), 'x')
})

test('newForPopUp: only unseen, unread, fresh notifications', () => {
  const now = 1_000_000_000
  const at = (ms) => ({ toMillis: () => ms })
  const list = [
    { id: 'old', read: false, createdAt: at(now - 60_000) }, // already known
    { id: 'new', read: false, createdAt: at(now - 5_000) },
    { id: 'read', read: true, createdAt: at(now) },
    { id: 'stale', read: false, createdAt: at(now - 10 * 60_000) },
    { id: 'pending', read: false }, // just written, no server time yet
  ]
  assert.deepEqual(newForPopUp(list, new Set(['old']), now).map((n) => n.id), ['new', 'pending'])
})
