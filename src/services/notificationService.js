import {
  collection, doc, onSnapshot, setDoc, updateDoc, writeBatch, serverTimestamp,
} from '@/firebase/sdk'
import { db } from '@/firebase/config'
import { KEEP, newestFirst } from '@/utils/notifications'

// Notifications are kept per person in users/{uid}/notifications (firestore.rules: only the owner reads, marks read or deletes;
// someone who shares a workspace with them can add one, but only as themselves).
const inbox = (uid) => collection(db, 'users', uid, 'notifications')

export function subscribeNotifications(uid, onData, onError) {
  return onSnapshot(inbox(uid), (snap) => onData(newestFirst(snap.docs.map((d) => ({ id: d.id, ...d.data() })))), onError)
}

// items = [{ uid, data }]. Each is saved on its own, so one person who has left the workspace does not stop the others.
// Returns [{ uid, id }] of what was saved (the desktop pop-up function needs them).
export async function sendNotifications(items) {
  const results = await Promise.allSettled(items.map(async ({ uid, data }) => {
    const ref = doc(inbox(uid))
    await setDoc(ref, { ...data, createdAt: serverTimestamp() })
    return { uid, id: ref.id }
  }))
  return results.filter((r) => r.status === 'fulfilled').map((r) => r.value)
}

export const markRead = (uid, id) => updateDoc(doc(db, 'users', uid, 'notifications', id), { read: true })

async function batched(uid, ids, apply) {
  for (let i = 0; i < ids.length; i += 400) {
    const batch = writeBatch(db)
    ids.slice(i, i + 400).forEach((id) => apply(batch, doc(db, 'users', uid, 'notifications', id)))
    await batch.commit()
  }
}
export const markAllRead = (uid, ids) => batched(uid, ids, (b, ref) => b.update(ref, { read: true }))
export const removeMany = (uid, ids) => batched(uid, ids, (b, ref) => b.delete(ref))

// Keeps only the newest KEEP; returns the ids that should go
export const surplus = (items) => items.slice(KEEP).map((n) => n.id)
