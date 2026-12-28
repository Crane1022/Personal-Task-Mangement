// Firestore rules tests. They need the Firebase emulator (Java), so they are skipped on a normal `npm test`. Run them with:
//   npm i --no-save firebase @firebase/rules-unit-testing
//   firebase emulators:exec --project demo-tms --only firestore "node --test test/rules.test.js"
import test from 'node:test'
import { readFileSync } from 'node:fs'

const hostPort = process.env.FIRESTORE_EMULATOR_HOST
const skip = !hostPort && 'needs the Firestore emulator (see the comment at the top of this file)'

test('firestore.rules', { skip }, async (t) => {
  const { initializeTestEnvironment, assertSucceeds, assertFails } = await import('@firebase/rules-unit-testing')
  const { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where, serverTimestamp, writeBatch, deleteField, arrayRemove } = await import('firebase/firestore')
  const [host, port] = hostPort.split(':')
  const env = await initializeTestEnvironment({ projectId: 'demo-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host, port: Number(port) } })
  const dbs = {}
  const as = (uid, verified = true) => (dbs[uid + verified] ??= env.authenticatedContext(uid, { email: `${uid}@x.com`, email_verified: verified }).firestore())
  const ref = (uid, ...path) => doc(as(uid), ...path)
  const profile = (uid, extra = {}) => ({ name: uid, email: `${uid}@x.com`, role: 'user', createdAt: serverTimestamp(), ...extra })
  const ws = (uid, extra = {}) => ({ name: 'Home', createdBy: uid, members: { [uid]: 'admin' }, memberIds: [uid], superPrivate: false, ...extra })
  const boardOf = (uid, wid, extra = {}) => ({ workspaceId: wid, name: 'Board', createdBy: uid, members: {}, ...extra })
  const ID = (c) => c.repeat(20)
  const W = ID('w'), B = ID('b')

  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    for (const uid of ['owner', 'member', 'viewer', 'stranger']) await setDoc(doc(db, 'users', uid), { ...profile(uid), createdAt: new Date() })
    await setDoc(doc(db, 'users', 'site'), { ...profile('site'), role: 'admin', createdAt: new Date() })
    await setDoc(doc(db, 'workspaces', W), ws('owner', { members: { owner: 'admin', member: 'member', viewer: 'viewer' }, memberIds: ['owner', 'member', 'viewer'] }))
    await setDoc(doc(db, 'boards', B), boardOf('owner', W))
    await setDoc(doc(db, 'tasks', 't1'), { boardId: B, workspaceId: W, columnId: 'c1', title: 't', assignedTo: ['stranger'], createdBy: 'owner', createdAt: new Date() })
    await setDoc(doc(db, 'columns', 'c1'), { boardId: B, name: 'TODO', position: 1 })
    await setDoc(doc(db, 'tasks', 't1', 'comments', 'k1'), { text: 'hi', userId: 'owner' })
    await setDoc(doc(db, 'workspaces', ID('x')), ws('stranger'))
    await setDoc(doc(db, 'boards', ID('y')), boardOf('stranger', ID('x')))
  })

  await t.test('sign-up: own profile only, confirmed email, no special role', async () => {
    await assertFails(setDoc(doc(as('new1', false), 'users', 'new1'), profile('new1'))) // email not confirmed
    await assertFails(setDoc(ref('new1', 'users', 'new1'), profile('new1', { role: 'admin' })))
    await assertFails(setDoc(ref('new1', 'users', 'new1'), profile('new1', { email: 'owner@x.com' })))
    await assertFails(setDoc(ref('new1', 'users', 'new2'), profile('new1')))
    await assertFails(setDoc(ref('new1', 'emails', 'owner@x.com'), { uid: 'new1' })) // somebody else's address
    await assertFails(setDoc(doc(as('new1', false), 'emails', 'new1@x.com'), { uid: 'new1' }))
    await assertSucceeds(setDoc(ref('new1', 'emails', 'new1@x.com'), { uid: 'new1' }))
    await assertSucceeds(setDoc(ref('new1', 'users', 'new1'), profile('new1')))
    // then their own workspace and Main board, as the app makes them
    await assertSucceeds(getDoc(ref('new1', 'boards', 'new1')))
    const home = () => setDoc(ref('new1', 'workspaces', 'new1'), ws('new1', { createdAt: serverTimestamp() }))
    await assertSucceeds(home())
    await assertSucceeds(home()) // the connection dropped before the board was made: the app tries again
    await assertSucceeds(setDoc(ref('new1', 'boards', 'new1'), boardOf('new1', 'new1')))
    await assertSucceeds(setDoc(ref('new1', 'columns', 'n1'), { boardId: 'new1', name: 'TODO', position: 1 }))
  })
  await t.test('nobody can list the people or emails, or give themselves a role', async () => {
    await assertFails(getDocs(collection(as('stranger'), 'users')))
    await assertFails(getDocs(collection(as('site'), 'users')))
    await assertFails(getDocs(collection(as('stranger'), 'emails')))
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'users', 'owner')))
    await assertFails(updateDoc(ref('stranger', 'users', 'stranger'), { role: 'admin' }))
    await assertFails(updateDoc(ref('stranger', 'users', 'stranger'), { email: 'owner@x.com' }))
    await assertFails(updateDoc(ref('site', 'users', 'stranger'), { role: 'admin' }))
    await assertSucceeds(updateDoc(ref('stranger', 'users', 'stranger'), { displayName: 'Ana' }))
  })
  await t.test('a stranger sees nothing of somebody else\'s work, even when named on a task; nor does the site owner', async () => {
    for (const who of ['stranger', 'site']) {
      await assertFails(getDoc(ref(who, 'workspaces', W)))
      await assertFails(getDoc(ref(who, 'boards', B)))
      await assertFails(getDoc(ref(who, 'tasks', 't1')))
      await assertFails(getDoc(ref(who, 'columns', 'c1')))
      await assertFails(getDocs(collection(as(who), 'tasks', 't1', 'comments')))
      await assertFails(getDocs(collection(as(who), 'tasks')))
      await assertFails(getDocs(collection(as(who), 'workspaces')))
      await assertFails(getDocs(query(collection(as(who), 'tasks'), where('boardId', '==', B))))
      await assertFails(updateDoc(ref(who, 'tasks', 't1'), { title: 'x' }))
      await assertFails(deleteDoc(ref(who, 'tasks', 't1')))
      await assertFails(updateDoc(ref(who, 'workspaces', W), { [`members.${who}`]: 'admin' }))
    }
  })
  await t.test('members work, viewers look, columns belong to admins', async () => {
    await assertSucceeds(getDocs(query(collection(as('member'), 'tasks'), where('boardId', '==', B))))
    await assertSucceeds(getDocs(query(collection(as('member'), 'workspaces'), where('memberIds', 'array-contains', 'member'))))
    await assertSucceeds(updateDoc(ref('member', 'tasks', 't1'), { title: 'x', blockedBy: ['x1'] }))
    await assertFails(updateDoc(ref('member', 'tasks', 't1'), { createdBy: 'member' }))
    await assertFails(updateDoc(ref('member', 'tasks', 't1'), { blockedBy: Array.from({ length: 21 }, (_, i) => 'x' + i) }))
    await assertFails(updateDoc(ref('member', 'tasks', 't1'), { boardId: ID('y'), workspaceId: ID('x') })) // a board they are not on
    await assertFails(deleteDoc(ref('member', 'tasks', 't1'))) // not theirs
    await assertSucceeds(getDoc(ref('viewer', 'tasks', 't1')))
    await assertFails(updateDoc(ref('viewer', 'tasks', 't1'), { title: 'y' }))
    await assertSucceeds(updateDoc(ref('member', 'columns', 'c1'), { position: 5 }))
    await assertFails(updateDoc(ref('member', 'columns', 'c1'), { name: 'NO' }))
    await assertFails(updateDoc(ref('viewer', 'columns', 'c1'), { position: 6 }))
    await assertSucceeds(updateDoc(ref('owner', 'columns', 'c1'), { name: 'DOING' }))
  })
  await t.test('a new task with its first activity record, in one write', async () => {
    const make = (uid, id, extra = {}) => {
      const b = writeBatch(as(uid))
      b.set(ref(uid, 'tasks', id), { boardId: B, workspaceId: W, columnId: 'c1', title: 'n', assignedTo: [], createdBy: uid, activitySeq: 1, ...extra })
      b.set(ref(uid, 'task_activities', `${id}_0`), { taskId: id, seq: 1, userId: uid, userName: uid, action: 'created', detail: '', createdAt: serverTimestamp() })
      return b.commit()
    }
    await assertSucceeds(make('member', 'n1'))
    await assertFails(make('viewer', 'n2'))
    await assertFails(make('stranger', 'n3'))
    await assertFails(make('member', 'n4', { workspaceId: ID('x') }))
    await assertSucceeds(deleteDoc(ref('member', 'tasks', 'n1')))
  })
  await t.test('workspaces: anyone makes their own; ids of other people are refused; the owner stays', async () => {
    await assertSucceeds(setDoc(ref('member', 'workspaces', ID('m')), ws('member')))
    await assertFails(setDoc(ref('stranger', 'workspaces', 'member'), ws('stranger')))
    await assertFails(setDoc(ref('stranger', 'workspaces', ID('q')), ws('owner')))
    await assertFails(setDoc(ref('stranger', 'boards', 'member'), boardOf('stranger', ID('x'))))
    await assertFails(setDoc(ref('member', 'boards', ID('z')), boardOf('member', W)))
    await assertFails(updateDoc(ref('owner', 'workspaces', W), { members: { member: 'admin' }, memberIds: ['member'] }))
    await assertFails(updateDoc(ref('member', 'workspaces', W), { name: 'hacked' }))
    await assertFails(updateDoc(ref('member', 'workspaces', W), { 'members.member': 'admin' }))
  })
  await t.test('leaving: only yourself, never the owner', async () => {
    const out = (uid, who) => updateDoc(ref(uid, 'workspaces', W), { [`members.${who}`]: deleteField(), memberIds: arrayRemove(who), updatedAt: serverTimestamp() })
    await assertFails(out('viewer', 'member'))
    await assertFails(out('owner', 'owner'))
    await assertSucceeds(out('viewer', 'viewer'))
    await assertFails(getDoc(ref('viewer', 'tasks', 't1')))
    await assertSucceeds(updateDoc(ref('owner', 'workspaces', W), { 'members.viewer': 'viewer', memberIds: ['owner', 'member', 'viewer'] }))
  })
  await t.test('shared control: only the owner switches it; members then have chat, strangers do not', async () => {
    const msg = (uid) => ({ text: 'hi', userId: uid, userName: uid, createdAt: serverTimestamp() })
    await assertFails(setDoc(ref('member', 'workspaces', W, 'messages', 'a'), msg('member')))
    await assertFails(updateDoc(ref('member', 'workspaces', W), { superPrivate: true }))
    await assertSucceeds(updateDoc(ref('owner', 'workspaces', W), { superPrivate: true }))
    await assertSucceeds(setDoc(ref('member', 'workspaces', W, 'messages', 'a'), msg('member')))
    await assertFails(getDoc(ref('stranger', 'workspaces', W, 'messages', 'a')))
    await assertFails(updateDoc(ref('member', 'workspaces', W), { superPrivate: false }))
    await assertSucceeds(updateDoc(ref('owner', 'workspaces', W), { superPrivate: false }))
  })
  await t.test('notifications: only between people who share the named workspace', async () => {
    const n = (by, wid) => ({ type: 'assigned', title: 't', body: '', taskId: 't1', boardId: B, workspaceId: wid, byId: by, byName: by, read: false, createdAt: serverTimestamp() })
    await assertSucceeds(setDoc(ref('member', 'users', 'owner', 'notifications', 'a'), n('member', W)))
    await assertFails(setDoc(ref('stranger', 'users', 'owner', 'notifications', 'b'), n('stranger', W)))
    await assertFails(setDoc(ref('stranger', 'users', 'owner', 'notifications', 'c'), n('stranger', ID('x'))))
    await assertFails(getDoc(ref('member', 'users', 'owner', 'notifications', 'a')))
  })
  await t.test('comments and files follow their task', async () => {
    const f = (uid, id, ...rest) => ref(uid, 'tasks', 't1', 'files', id, ...rest)
    const meta = (uid, extra = {}) => ({ name: 'Q.pdf', type: 'application/pdf', size: 1000, kind: 'pdf', chunks: 2, complete: false, addedBy: uid, createdAt: serverTimestamp(), ...extra })
    const say = (uid) => setDoc(ref(uid, 'tasks', 't1', 'comments', `c-${uid}`), { text: 'x', userId: uid, userName: uid, createdAt: serverTimestamp() })
    await assertSucceeds(say('member')); await assertFails(say('viewer')); await assertFails(say('site'))
    await assertSucceeds(setDoc(f('member', 'F1'), meta('member')))
    await assertFails(setDoc(f('viewer', 'F2'), meta('viewer')))
    await assertFails(setDoc(f('stranger', 'F3'), meta('stranger')))
    await assertFails(setDoc(f('member', 'F4'), meta('member', { chunks: 11 })))
    await assertSucceeds(setDoc(f('member', 'F1', 'chunks', '0'), { data: 'aGVsbG8=' }))
    await assertFails(setDoc(f('member', 'F1', 'chunks', '2'), { data: 'x' }))
    await assertFails(setDoc(f('owner', 'F1', 'chunks', '1'), { data: 'x' }))
    await assertSucceeds(updateDoc(f('member', 'F1'), { complete: true }))
    await assertFails(setDoc(f('member', 'F1', 'chunks', '0'), { data: 'changed' }))
    await assertSucceeds(getDoc(f('viewer', 'F1', 'chunks', '0')))
    await assertFails(getDoc(f('stranger', 'F1', 'chunks', '0')))
    await assertFails(deleteDoc(f('viewer', 'F1')))
    await assertSucceeds(deleteDoc(f('owner', 'F1', 'chunks', '0')))
  })
  await t.test('festive events: read by all, changed only by the site owner', async () => {
    await assertSucceeds(setDoc(ref('site', 'festive', 'settings'), { enabled: true }))
    await assertSucceeds(getDoc(ref('stranger', 'festive', 'settings')))
    await assertFails(setDoc(ref('owner', 'festive', 'settings'), { enabled: false }))
  })
  await env.cleanup()
})
