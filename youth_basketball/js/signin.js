// Everything a person sees before they're in.
import { field, h } from './ui.js';

const MISMATCH = 'That email and password don’t match. Try again, or reset your password.';
const MESSAGES = {
  'auth/invalid-credential': MISMATCH,
  // Sent instead of the above when email enumeration protection is off.
  'auth/wrong-password': MISMATCH,
  'auth/user-not-found': MISMATCH,
  'auth/email-already-in-use': 'That email already has an account. Sign in instead.',
  'auth/weak-password': 'Use a password of at least 8 characters.',
  'auth/invalid-email': 'Enter a full email address.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.',
  'auth/network-request-failed': 'No internet connection. Reconnect and try again.',
};
export const explain = (err) =>
  MESSAGES[err.code] || (err.code ? `Something went wrong (${err.code}). Try again.` : err.message);

// Runs an action from a button or form, showing its result underneath.
function runner(note) {
  return async (action, done) => {
    note.textContent = '';
    try {
      await action();
      if (done) note.textContent = done;
    } catch (err) {
      note.textContent = explain(err);
    }
  };
}

export function signInPage(store, mode = 'in') {
  const note = h('p', { class: 'form-error', role: 'alert' });
  const run = runner(note);
  const isNew = mode === 'up';
  const email = h('input', { type: 'email', name: 'email', autocomplete: 'username', autocapitalize: 'none' });
  const password = h('input', { type: 'password', name: 'password', autocomplete: isNew ? 'new-password' : 'current-password' });

  const page = h('form', {
    class: 'panel', novalidate: true,
    onsubmit(e) {
      e.preventDefault();
      if (!email.value.trim() || !password.value) note.textContent = 'Enter your email and password.';
      else if (isNew && password.value.length < 8) note.textContent = MESSAGES['auth/weak-password'];
      else run(() => (isNew ? store.signUp : store.signIn)(email.value, password.value));
    },
  },
  h('h1', {}, isNew ? 'Create your account' : 'Sign in'),
  h('p', { class: 'sub' }, isNew
    ? 'Use the email address your coach has on file. Players under 13 should use a parent’s account.'
    : 'For coaches, players and parents of our two teams.'),
  field('Email', email),
  field('Password', password, isNew ? 'At least 8 characters' : null),
  note,
  h('button', { class: 'btn primary wide' }, isNew ? 'Create account' : 'Sign in'),
  h('div', { class: 'panel-links' },
    h('button', {
      type: 'button', class: 'btn quiet',
      onclick: () => page.replaceWith(signInPage(store, isNew ? 'in' : 'up')),
    }, isNew ? 'I already have an account' : 'Create an account'),
    !isNew && h('button', {
      type: 'button', class: 'btn quiet',
      onclick() {
        if (email.value.trim()) run(() => store.resetPassword(email.value), 'If that email has an account, a reset link is on its way.');
        else note.textContent = 'Enter your email first, then tap this again.';
      },
    }, 'Forgot password')));
  return page;
}

function waitingPage(title, text, store, ...actions) {
  const note = h('p', { class: 'form-error', role: 'alert' });
  const run = runner(note);
  return h('div', { class: 'panel' }, h('h1', {}, title), h('p', {}, text), note,
    actions.map(({ label, action, done, primary }) =>
      h('button', { class: primary ? 'btn primary wide' : 'btn wide', onclick: () => run(action, done) }, label)),
    h('div', { class: 'panel-links' },
      h('button', { class: 'btn quiet', onclick: () => run(store.signOut) }, 'Sign out')));
}

export const unverifiedPage = (store, email) => waitingPage(
  'Check your email', `We sent a link to ${email}. Open it to confirm the address is yours, then come back here.`, store,
  {
    label: 'I’ve opened the link', primary: true,
    async action() {
      if (!(await store.checkVerified())) throw new Error('That address isn’t confirmed yet. Check your spam folder too.');
    },
  },
  { label: 'Send the link again', action: store.resendVerification, done: 'Sent.' });

export const noAccessPage = (store, email) => waitingPage(
  'Almost there', `${email} isn’t on the team list yet. Ask your coach to add this exact address. This page updates by itself once they do.`, store);

export const errorPage = (store, message) => waitingPage(
  'Couldn’t load the team', message, store,
  { label: 'Try again', primary: true, action: async () => window.location.reload() });
