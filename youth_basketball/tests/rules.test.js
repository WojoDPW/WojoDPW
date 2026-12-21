// Checks firestore.rules against the local Firestore emulator (needs Java).
//   cd youth_basketball/tests && npm install && npm test
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';

const PLAYER = { firstName: 'Wren', lastName: 'Maple', number: '7', positions: ['PG'], active: true };
const TEAM = { name: 'Blue', color: '#1d4ed8', order: 0 };
const person = (role, teamIds = []) => ({ name: role, role, teamIds });

let env;
const as = (who, verified = true) =>
  env.authenticatedContext(who, { email: `${who}@example.com`, email_verified: verified }).firestore();

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-youth-basketball',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'access/admin@example.com'), person('admin'));
    await setDoc(doc(db, 'access/coach@example.com'), person('coach', ['a']));
    await setDoc(doc(db, 'access/family@example.com'), person('family', ['a']));
    for (const id of ['a', 'b']) {
      await setDoc(doc(db, `teams/${id}`), TEAM);
      await setDoc(doc(db, `teams/${id}/players/p1`), PLAYER);
    }
  });
});

const setVisibility = (teamVisibility) =>
  env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'settings/app'), { teamVisibility }));

test('people without access see nothing', async () => {
  const outsiders = [env.unauthenticatedContext().firestore(), as('stranger'), as('admin', false)];
  for (const db of outsiders) {
    await assertFails(getDocs(collection(db, 'teams')));
    await assertFails(getDocs(collection(db, 'teams/a/players')));
    await assertFails(getDocs(collection(db, 'access')));
    await assertFails(getDoc(doc(db, 'settings/app')));
    await assertFails(setDoc(doc(db, 'teams/a/players/p2'), PLAYER));
  }
});

test('nobody can grant themselves access', async () => {
  await assertFails(setDoc(doc(as('stranger'), 'access/stranger@example.com'), person('admin')));
  await assertFails(updateDoc(doc(as('family'), 'access/family@example.com'), { role: 'coach' }));
  await assertFails(updateDoc(doc(as('coach'), 'access/coach@example.com'), { role: 'admin' }));
});

test('families view both rosters but change nothing', async () => {
  const db = as('family');
  await assertSucceeds(getDocs(collection(db, 'teams')));
  await assertSucceeds(getDocs(collection(db, 'teams/a/players')));
  await assertSucceeds(getDocs(collection(db, 'teams/b/players')));
  await assertFails(setDoc(doc(db, 'teams/a/players/p2'), PLAYER));
  await assertFails(updateDoc(doc(db, 'teams/a/players/p1'), { number: '9' }));
  await assertFails(deleteDoc(doc(db, 'teams/a/players/p1')));
  await assertFails(setDoc(doc(db, 'teams/a'), TEAM));
});

test('coaches edit both rosters but not teams, settings or access', async () => {
  const db = as('coach');
  await assertSucceeds(setDoc(doc(db, 'teams/b/players/p2'), PLAYER));
  await assertSucceeds(updateDoc(doc(db, 'teams/a/players/p1'), { number: '00' }));
  await assertSucceeds(deleteDoc(doc(db, 'teams/a/players/p1')));
  await assertFails(setDoc(doc(db, 'teams/a'), TEAM));
  await assertFails(setDoc(doc(db, 'settings/app'), { teamVisibility: 'own' }));
  await assertFails(setDoc(doc(db, 'access/new@example.com'), person('coach')));
});

test('only the admin can list who has access; others see just their own entry', async () => {
  await assertSucceeds(getDocs(collection(as('admin'), 'access')));
  for (const who of ['coach', 'family']) {
    await assertFails(getDocs(collection(as(who), 'access')));
    await assertSucceeds(getDoc(doc(as(who), `access/${who}@example.com`)));
    await assertFails(getDoc(doc(as(who), 'access/admin@example.com')));
  }
});

test('the admin manages teams, settings and access, but cannot lock themselves out', async () => {
  const db = as('admin');
  await assertSucceeds(setDoc(doc(db, 'teams/a'), { ...TEAM, name: 'Renamed' }));
  await assertSucceeds(setDoc(doc(db, 'settings/app'), { teamVisibility: 'own' }));
  await assertSucceeds(setDoc(doc(db, 'access/new@example.com'), person('coach')));
  await assertSucceeds(deleteDoc(doc(db, 'access/new@example.com')));
  await assertFails(deleteDoc(doc(db, 'access/admin@example.com')));
  await assertFails(setDoc(doc(db, 'access/admin@example.com'), person('family')));
});

test('"own teams only" limits coaches and families, not the admin', async () => {
  await setVisibility('own');
  for (const who of ['coach', 'family']) {
    await assertSucceeds(getDocs(collection(as(who), 'teams/a/players')));
    await assertFails(getDocs(collection(as(who), 'teams/b/players')));
  }
  await assertFails(setDoc(doc(as('coach'), 'teams/b/players/p2'), PLAYER));
  await assertSucceeds(getDocs(collection(as('admin'), 'teams/b/players')));
});

test('removing someone from the list ends their access', async () => {
  await assertSucceeds(deleteDoc(doc(as('admin'), 'access/family@example.com')));
  await assertFails(getDocs(collection(as('family'), 'teams/a/players')));
});

test('malformed records are rejected', async () => {
  const db = as('admin');
  await assertFails(setDoc(doc(db, 'teams/a/players/x'), { ...PLAYER, birthday: '2015-01-01' }));
  await assertFails(setDoc(doc(db, 'teams/a/players/x'), { ...PLAYER, number: '123' }));
  await assertFails(setDoc(doc(db, 'teams/a/players/x'), { ...PLAYER, firstName: '' }));
  await assertFails(setDoc(doc(db, 'access/Upper@Example.com'), person('coach')));
  await assertFails(setDoc(doc(db, 'access/new@example.com'), person('owner')));
  await assertFails(setDoc(doc(db, 'teams/a'), { ...TEAM, color: 'red;}' }));
});
