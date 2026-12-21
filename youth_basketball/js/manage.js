// Manage page (admin only): the teams, who has access, and what they can see.
import { ROLES, TEAM_COLORS, byName, newId } from './model.js';
import { checked, choices, field, h, openForm } from './ui.js';

export function managePage(ctx) {
  const { state, store, save } = ctx;
  const teamNames = (ids) => state.teams.filter((t) => ids.includes(t.id)).map((t) => t.name).join(' and ');

  const person = (p) => h('button', { class: 'line', onclick: () => personForm(ctx, p) },
    h('span', { class: 'line-main' }, h('b', {}, p.name || p.email), h('span', { class: 'sub' }, p.email)),
    h('span', { class: 'line-side' }, teamNames(p.teamIds) || 'No team'));

  return h('section', { class: 'manage' },
    h('div', { class: 'page-head' }, h('h1', {}, 'Manage')),

    h('h2', {}, 'Teams'),
    h('div', { class: 'lines' }, state.teams.map((t) =>
      h('button', { class: 'line', onclick: () => teamForm(ctx, t) },
        h('span', { class: 'team-dot', style: { '--swatch': t.color } }),
        h('span', { class: 'line-main' }, h('b', {}, t.name)),
        h('span', { class: 'line-side' }, 'Edit')))),

    h('div', { class: 'section-head' },
      h('h2', {}, 'People with access'),
      h('button', { class: 'btn primary', onclick: () => personForm(ctx) }, 'Add person')),
    Object.entries(ROLES).map(([role, { label, summary }]) => {
      const people = state.people.filter((p) => p.role === role).sort(byName);
      return h('div', { class: 'role-group' },
        h('h3', {}, label, h('span', { class: 'sub' }, summary)),
        people.length
          ? h('div', { class: 'lines' }, people.map(person))
          : h('p', { class: 'empty small' }, 'Nobody yet.'));
    }),

    h('h2', {}, 'Who sees which team'),
    h('form', {
      onchange: (e) => save(store.saveSettings({ teamVisibility: e.target.value }), 'Saved'),
    }, choices('Coaches, players and parents see', 'teamVisibility', [
      { value: 'all', label: 'Both teams' },
      { value: 'own', label: 'Only their own team' },
    ], [state.settings.teamVisibility], { single: true })));
}

function teamForm({ store, save }, team) {
  openForm({
    title: 'Edit team',
    body: [
      field('Team name', h('input', { type: 'text', name: 'name', value: team.name, maxlength: 40, autocomplete: 'off' })),
      colorChoices('color', team.color),
    ],
    submitLabel: 'Save',
    onSubmit(f) {
      const name = f.elements.name.value.trim();
      if (!name) return 'Enter a team name.';
      save(store.saveTeams([{ ...team, name, color: checked(f, 'color')[0] || team.color }]));
      return null;
    },
  });
}

const colorChoices = (name, selected) => choices('Color', name,
  Object.entries(TEAM_COLORS).map(([value, label]) => ({ value, label, title: label, color: value })),
  [selected], { single: true });

function personForm({ state, store, save }, person) {
  const p = person || { email: '', name: '', role: 'family', teamIds: [] };
  const isMe = person && p.email === state.user.email;
  openForm({
    title: person ? p.name || p.email : 'Add person',
    body: [
      field('Email', h('input', {
        type: 'email', name: 'email', value: p.email, readonly: Boolean(person),
        autocomplete: 'off', autocapitalize: 'none', maxlength: 200,
      }), person ? null : 'They sign up with this exact address. For a player, use a parent’s email.'),
      field('Name', h('input', { type: 'text', name: 'name', value: p.name, maxlength: 80, autocomplete: 'off' })),
      isMe
        ? h('p', { class: 'hint' }, 'This is you. You can’t remove your own admin access.')
        : choices('Role', 'role', Object.entries(ROLES).map(([value, r]) => ({ value, label: r.label })), [p.role], { single: true }),
      choices('Team', 'teamIds', state.teams.map((t) => ({ value: t.id, label: t.name })), p.teamIds),
    ],
    submitLabel: 'Save',
    danger: person && !isMe && {
      label: 'Remove access',
      confirm: 'Tap again to remove',
      run: () => save(store.deletePerson(p.email), 'Access removed'),
    },
    onSubmit(f) {
      const email = f.elements.email.value.trim().toLowerCase();
      if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email)) return 'Enter a full email address.';
      if (!person && state.people.some((x) => x.email === email)) return 'That email already has access.';
      save(store.savePerson({
        email,
        name: f.elements.name.value.trim(),
        role: isMe ? p.role : checked(f, 'role')[0],
        teamIds: checked(f, 'teamIds'),
      }), person ? null : 'Added. Ask them to sign up with that email.');
      return null;
    },
  });
}

// Shown to the admin once, before any team exists.
export function firstTeamsPage({ store, save }) {
  const colors = Object.keys(TEAM_COLORS);
  return h('form', {
    class: 'panel',
    onsubmit(e) {
      e.preventDefault();
      const f = e.target;
      save(store.saveTeams([0, 1].map((i) => ({
        id: newId(),
        name: f.elements[`name${i}`].value.trim() || `Team ${i + 1}`,
        color: checked(f, `color${i}`)[0],
        order: i,
      }))));
    },
  },
  h('h1', {}, 'Name your two teams'),
  h('p', { class: 'sub' }, 'You can change these later under Manage.'),
  [0, 1].map((i) => h('div', { class: 'team-setup' },
    field(i ? 'Second team' : 'First team', h('input', { type: 'text', name: `name${i}`, maxlength: 40, autocomplete: 'off' })),
    colorChoices(`color${i}`, colors[i]))),
  h('button', { class: 'btn primary wide' }, 'Create teams'));
}
