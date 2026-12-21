// Picks the data store, tracks which team and page are showing, and draws them.
import { firebaseConfig } from './firebase-config.js';
import { ROLES, canManage, canSeeTeam } from './model.js';
import { firstTeamsPage, managePage } from './manage.js';
import { rosterPage } from './roster.js';
import { errorPage, explain, noAccessPage, signInPage, unverifiedPage } from './signin.js';
import { h, toast } from './ui.js';

// To add a page (plays, stats, lessons), add it here. A page is a function that
// takes { state, team, store, save } and returns an element.
const PAGES = [
  { id: 'roster', label: 'Roster', render: rosterPage, perTeam: true },
  { id: 'manage', label: 'Manage', render: managePage, allowed: canManage },
];

const TEAM_KEY = 'youth-basketball-team';
const root = document.getElementById('app');
let store;
let state = { status: 'loading' };
let teamId = localStorage.getItem(TEAM_KEY);

// Reports the outcome of a write. The page itself updates from the store.
function save(promise, message) {
  promise.catch((err) => toast(err.code === 'permission-denied'
    ? 'That wasn’t saved. Your access may have changed.' : `That wasn’t saved. ${explain(err)}`));
  if (message) toast(message);
}

function header(pages, page, teams, team) {
  return h('header', { class: 'top' },
    h('div', { class: 'bar' },
      pages.length > 1 && h('nav', { class: 'tabs', 'aria-label': 'Pages' }, pages.map((p) =>
        h('a', { href: `#${p.id}`, 'aria-current': p === page && 'page' }, p.label))),
      h('span', { class: 'spacer' }),
      state.demo
        ? h('label', { class: 'view-as' }, 'View as ', h('select', {
          onchange: (e) => store.setDemoRole(e.target.value),
        }, Object.entries(ROLES).map(([id, r]) =>
          h('option', { value: id, selected: id === state.access.role }, r.label))))
        : h('button', {
          class: 'btn quiet on-color',
          onclick: () => store.signOut().catch((err) => toast(explain(err))),
        }, 'Sign out')),
    page.perTeam && teams.length > 1 && h('div', { class: 'team-switch', role: 'group', 'aria-label': 'Team' },
      teams.map((t) => h('button', {
        'aria-pressed': String(t === team),
        onclick() {
          teamId = t.id;
          localStorage.setItem(TEAM_KEY, teamId);
          draw();
        },
      }, t.name))));
}

function content() {
  switch (state.status) {
    case 'loading': return h('p', { class: 'empty' }, 'Loading…');
    case 'signedOut': return signInPage(store);
    case 'unverified': return unverifiedPage(store, state.user.email);
    case 'noAccess': return noAccessPage(store, state.user.email);
    case 'error': return errorPage(store, state.message);
    default: return null;
  }
}

function draw() {
  const waiting = content();
  if (waiting) {
    document.documentElement.style.removeProperty('--team');
    root.replaceChildren(h('main', {}, waiting));
    return;
  }

  const pages = PAGES.filter((p) => !p.allowed || p.allowed(state.access));
  const page = pages.find((p) => `#${p.id}` === window.location.hash) || pages[0];
  const teams = state.teams.filter((t) => canSeeTeam(state.access, state.settings, t.id));
  const team = teams.find((t) => t.id === teamId) || teams[0];
  if (page.perTeam && team) document.documentElement.style.setProperty('--team', team.color);
  else document.documentElement.style.removeProperty('--team');

  const ctx = { state, team, store, save };
  let body;
  if (!state.teams.length && canManage(state.access)) body = firstTeamsPage(ctx);
  else if (page.perTeam && !team) body = h('p', { class: 'empty' }, 'You haven’t been added to a team yet. Ask your coach.');
  else body = page.render(ctx);

  root.replaceChildren(
    header(pages, page, teams, team),
    h('main', {},
      state.demo && h('p', { class: 'demo-note' },
        'Demo with made-up players. Changes stay in this browser only. ',
        h('button', { class: 'link', onclick: () => store.resetDemo() }, 'Start over')),
      body));
}

window.addEventListener('hashchange', () => {
  draw();
  window.scrollTo(0, 0);
});

async function start() {
  const params = new URLSearchParams(window.location.search);
  // ?emulator points the app at the local Firebase emulators, for testing.
  const emulator = params.has('emulator') && ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const config = emulator ? { apiKey: 'demo', projectId: 'demo-youth-basketball' } : firebaseConfig;
  const live = config.apiKey && !params.has('demo');

  draw();
  const { createStore } = await import(live ? './store-firebase.js' : './store-demo.js');
  let last = '';
  store = createStore((next) => {
    // Redrawing swaps out the buttons, which can swallow a tap in progress, so
    // only do it when something actually changed.
    const now = JSON.stringify(next);
    if (now === last) return;
    last = now;
    state = next;
    draw();
  }, { config, emulator });
}

start().catch((err) => {
  root.replaceChildren(h('main', {}, h('div', { class: 'panel' },
    h('h1', {}, 'Couldn’t start the app'),
    h('p', {}, 'Check your internet connection, then reload this page.'),
    h('p', { class: 'hint' }, err.message))));
});
