// S6: the Firestore rules in README.md, tested against the local emulator (never the live project).
// Run: cd tests/rules && npm install && npm test   (needs Java for the emulator)
import { test, before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, addDoc, collection, getDocs } from 'firebase/firestore';

const readme = fs.readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
const rules = readme.match(/```[a-z]*\n(rules_version[\s\S]*?)```/)[1].replace('PASTE_OWNER_USER_ID', 'owner-uid');
let env;
before(async () => { env = await initializeTestEnvironment({ projectId: 'demo-apex', firestore: { rules, host: '127.0.0.1', port: 8085 } }); });
after(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => { const db = c.firestore();
    await setDoc(doc(db, 'invites/friend@example.com'), { at: 1 });
    await setDoc(doc(db, 'users/friend/data/settings'), { j: '{}', u: 1 });
    await setDoc(doc(db, 'board/friend'), { name: 'Friend', tier: 2, prog: 0.5, week: 3, at: 1 });
    await setDoc(doc(db, 'reports/r1'), { screen: 'home', v: '0.87', note: 'hi', at: 1 });
  });
});
const owner = () => env.authenticatedContext('owner-uid', { email: 'owner@example.com', email_verified: true }).firestore();
const friend = () => env.authenticatedContext('friend', { email: 'friend@example.com', email_verified: true }).firestore();
const unverified = () => env.authenticatedContext('friend', { email: 'friend@example.com', email_verified: false }).firestore();
const stranger = () => env.authenticatedContext('stranger', { email: 'stranger@example.com', email_verified: true }).firestore();
const nobody = () => env.unauthenticatedContext().firestore();
const entry = (o = {}) => ({ name: 'Friend', tier: 3, prog: 0.2, week: 4, at: 2, ...o });
const report = (o = {}) => ({ screen: 'train', v: '0.87', note: 'The timer froze', at: 2, device: 'iPhone · Home Screen app · 393×852', ...o });

test('own data: an invited, verified friend reads and writes only their own', async () => {
  await assertSucceeds(getDoc(doc(friend(), 'users/friend/data/settings')));
  await assertSucceeds(setDoc(doc(friend(), 'users/friend/data/wk_2026-12'), { j: '[]', u: 2 }));
  await assertSucceeds(setDoc(doc(friend(), 'users/friend/photos/2026-12-01'), { c: 'x' }));
  await assertFails(getDoc(doc(stranger(), 'users/friend/data/settings')));
  await assertFails(getDoc(doc(owner(), 'users/friend/data/settings'))); // not even the owner reads a friend's data
  await assertFails(setDoc(doc(stranger(), 'users/stranger/data/settings'), { j: '{}' })); // not invited
  await assertFails(getDoc(doc(unverified(), 'users/friend/data/settings'))); // email not verified yet
  await assertFails(getDoc(doc(nobody(), 'users/friend/data/settings')));
  await assertSucceeds(setDoc(doc(owner(), 'users/owner-uid/data/settings'), { j: '{}' }));
});

test('invites: you can see your own invite; only the owner lists or writes them', async () => {
  await assertSucceeds(getDoc(doc(friend(), 'invites/friend@example.com')));
  await assertFails(getDoc(doc(stranger(), 'invites/friend@example.com')));
  await assertFails(getDocs(collection(friend(), 'invites')));
  await assertFails(setDoc(doc(friend(), 'invites/pal@example.com'), { at: 1 }));
  await assertSucceeds(setDoc(doc(owner(), 'invites/pal@example.com'), { at: 1 }));
  await assertSucceeds(getDocs(collection(owner(), 'invites')));
});

test('leaderboard: members read it; each writes only their own entry with only the allowed fields', async () => {
  await assertSucceeds(getDocs(collection(friend(), 'board')));
  await assertFails(getDocs(collection(stranger(), 'board')));
  await assertSucceeds(setDoc(doc(friend(), 'board/friend'), entry({ lifts: { bench: 3 } })));
  await assertFails(setDoc(doc(friend(), 'board/owner-uid'), entry()));
  await assertFails(setDoc(doc(friend(), 'board/friend'), entry({ email: 'friend@example.com' })));
  await assertFails(setDoc(doc(friend(), 'board/friend'), entry({ name: 'x'.repeat(25) })));
  await assertFails(setDoc(doc(friend(), 'board/friend'), entry({ name: '' })));
  await assertFails(setDoc(doc(friend(), 'board/friend'), entry({ tier: 7 })));
  await assertFails(setDoc(doc(friend(), 'board/friend'), entry({ prog: 1.5 })));
  await assertFails(setDoc(doc(friend(), 'board/friend'), entry({ week: 22 })));
  await assertFails(setDoc(doc(stranger(), 'board/stranger'), entry()));
  await assertSucceeds(deleteDoc(doc(friend(), 'board/friend')));
});

test('problem reports: members send one with only the five fields; only the owner reads or deletes them', async () => {
  await assertSucceeds(addDoc(collection(friend(), 'reports'), report()));
  await assertSucceeds(addDoc(collection(friend(), 'reports'), (({ device, ...r }) => r)(report()))); // device is optional
  await assertFails(addDoc(collection(friend(), 'reports'), report({ uid: 'friend' }))); // nothing personal can be added
  await assertFails(addDoc(collection(friend(), 'reports'), report({ note: '' })));
  await assertFails(addDoc(collection(friend(), 'reports'), report({ note: 'x'.repeat(1001) })));
  await assertFails(addDoc(collection(friend(), 'reports'), report({ screen: 'x'.repeat(41) })));
  await assertFails(addDoc(collection(friend(), 'reports'), report({ device: 'x'.repeat(41) })));
  await assertFails(addDoc(collection(friend(), 'reports'), report({ at: 'yesterday' })));
  await assertFails(addDoc(collection(stranger(), 'reports'), report()));
  await assertFails(addDoc(collection(nobody(), 'reports'), report()));
  await assertFails(getDocs(collection(friend(), 'reports')));
  await assertFails(getDoc(doc(friend(), 'reports/r1')));
  await assertFails(deleteDoc(doc(friend(), 'reports/r1')));
  await assertSucceeds(getDocs(collection(owner(), 'reports')));
  await assertSucceeds(deleteDoc(doc(owner(), 'reports/r1')));
});

test('anything else is closed', async () => {
  await assertFails(setDoc(doc(owner(), 'other/x'), { a: 1 }));
  await assertFails(getDoc(doc(friend(), 'other/x')));
});
