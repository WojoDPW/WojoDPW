// The real data store: Firebase Auth for sign-in, Firestore for data.
//
// Everything is a live subscription, so a change on one device shows up on the
// others, and the last-seen data is kept on the device so the app keeps working
// through a wifi drop. While offline, a write shows on screen straight away but
// its promise doesn't settle until the device reconnects, so don't await writes
// before updating the page.
import { initializeApp } from 'firebase/app';
import {
  connectAuthEmulator, createUserWithEmailAndPassword, getAuth, onAuthStateChanged, reload,
  sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut,
} from 'firebase/auth';
import {
  clearIndexedDbPersistence, collection, connectFirestoreEmulator, deleteDoc, doc, initializeFirestore,
  onSnapshot, persistentLocalCache, persistentMultipleTabManager, serverTimestamp, setDoc, terminate,
  waitForPendingWrites, writeBatch,
} from 'firebase/firestore';
import { canManage, canSeeTeam } from './model.js';

const clean = (email) => email.trim().toLowerCase();

export function createStore(onChange, { config, emulator }) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  if (emulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8180);
  }

  let user = null;
  let access, settings, teams, people, playersByTeam;
  let subs = new Map(); // name -> unsubscribe

  function stopAll() {
    subs.forEach((stop) => stop());
    subs = new Map();
    access = settings = teams = undefined;
    people = [];
    playersByTeam = {};
  }

  function drop(name) {
    subs.get(name)?.();
    subs.delete(name);
  }

  // Runs `onData` on every change until dropped. A refusal ends the
  // subscription; it is only a problem worth showing if access still stands.
  // Metadata changes are included so that "nothing here" from this device's
  // saved copy can be told apart from the server's answer.
  function listen(name, target, onData, onDenied) {
    if (subs.has(name)) return;
    subs.set(name, onSnapshot(target, { includeMetadataChanges: true }, onData, (err) => {
      subs.delete(name);
      if (err.code === 'permission-denied' && onDenied) onDenied();
      else onChange({ status: 'error', user, message: err.message });
    }));
  }

  function record(snap, key = 'id') {
    const { updatedAt, ...fields } = snap.data();
    return { ...fields, [key]: snap.id };
  }
  const rows = (snap, key) => snap.docs.map((d) => record(d, key));
  // The first admin is added by hand in the Firebase console with only a role.
  const person = (snap) => ({ name: '', teamIds: [], ...record(snap, 'email') });

  // Matches the subscriptions to what this person may currently see.
  function sync() {
    if (!access) return;
    listen('settings', doc(db, 'settings/app'), (snap) => {
      settings = { teamVisibility: snap.data()?.teamVisibility || 'all' };
      sync();
    }, () => {});
    listen('teams', collection(db, 'teams'), (snap) => {
      if (snap.empty && snap.metadata.fromCache) return;
      teams = rows(snap).sort((a, b) => a.order - b.order);
      sync();
    }, () => {});

    if (canManage(access)) {
      listen('people', collection(db, 'access'), (snap) => {
        people = snap.docs.map(person);
        publish();
      }, () => {});
    } else {
      drop('people');
      people = [];
    }

    if (settings && teams) {
      for (const { id } of teams) {
        if (canSeeTeam(access, settings, id)) {
          listen(`players/${id}`, collection(db, `teams/${id}/players`), (snap) => {
            playersByTeam = { ...playersByTeam, [id]: rows(snap) };
            publish();
          }, () => forget(id));
        } else {
          drop(`players/${id}`);
          forget(id);
        }
      }
    }
    publish();
  }

  function forget(teamId) {
    const { [teamId]: _, ...rest } = playersByTeam;
    playersByTeam = rest;
    publish();
  }

  function publish() {
    if (!access) return;
    if (!settings || !teams) onChange({ status: 'loading' });
    else onChange({ status: 'ready', user, access, settings, teams, people, playersByTeam });
  }

  async function onUser(account) {
    stopAll();
    user = account && { email: clean(account.email) };
    if (!account) return onChange({ status: 'signedOut' });
    if (!account.emailVerified) return onChange({ status: 'unverified', user });

    onChange({ status: 'loading' });
    // The rules read "verified" from the sign-in token, which can be older than
    // the verification itself.
    try {
      const { claims } = await account.getIdTokenResult();
      if (!claims.email_verified) await account.getIdToken(true);
    } catch {
      // Offline: carry on with what's saved on this device.
    }
    if (auth.currentUser !== account) return;

    listen('access', doc(db, 'access', user.email), (snap) => {
      if (snap.exists()) {
        access = person(snap);
        sync();
      } else if (!snap.metadata.fromCache) {
        for (const name of [...subs.keys()]) if (name !== 'access') drop(name);
        access = settings = teams = undefined;
        playersByTeam = {};
        onChange({ status: 'noAccess', user });
      }
    });
  }

  onAuthStateChanged(auth, onUser);

  const stamp = ({ id, email, ...fields }) => ({ ...fields, updatedAt: serverTimestamp() });
  const playerRef = (teamId, id) => doc(db, `teams/${teamId}/players`, id);

  return {
    signIn: (email, password) => signInWithEmailAndPassword(auth, clean(email), password),
    async signUp(email, password) {
      const { user: account } = await createUserWithEmailAndPassword(auth, clean(email), password);
      await sendEmailVerification(account);
    },
    resetPassword: (email) => sendPasswordResetEmail(auth, clean(email)),
    resendVerification: () => sendEmailVerification(auth.currentUser),
    async checkVerified() {
      await reload(auth.currentUser);
      if (!auth.currentUser.emailVerified) return false;
      await onUser(auth.currentUser);
      return true;
    },
    // Also wipes the names saved on this device. Refuses if that would lose
    // changes that haven't reached the server yet.
    async signOut() {
      const sent = await Promise.race([
        waitForPendingWrites(db).then(() => true),
        new Promise((resolve) => { setTimeout(resolve, 4000, false); }),
      ]);
      if (!sent) throw new Error('Some changes haven’t been saved yet. Reconnect to the internet, then sign out.');
      stopAll();
      await signOut(auth);
      await terminate(db);
      // Fails when the app is open in another tab, which still needs the data.
      await clearIndexedDbPersistence(db).catch(() => {});
      window.location.reload();
    },

    savePlayer: (teamId, p) => setDoc(playerRef(teamId, p.id), stamp(p)),
    // Keeps the same id, so stats recorded against the player still match.
    movePlayer(from, to, p) {
      const batch = writeBatch(db);
      batch.set(playerRef(to, p.id), stamp(p));
      batch.delete(playerRef(from, p.id));
      return batch.commit();
    },
    deletePlayer: (teamId, id) => deleteDoc(playerRef(teamId, id)),
    saveTeams(list) {
      const batch = writeBatch(db);
      list.forEach((t) => batch.set(doc(db, 'teams', t.id), stamp(t)));
      return batch.commit();
    },
    savePerson: (person) => setDoc(doc(db, 'access', person.email), stamp(person)),
    deletePerson: (email) => deleteDoc(doc(db, 'access', email)),
    saveSettings: ({ teamVisibility }) => setDoc(doc(db, 'settings/app'), stamp({ teamVisibility })),
  };
}
