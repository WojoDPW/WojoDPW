// Roster page: the selected team's players, and the form for editing one.
import { POSITIONS, byNumber, canEditRoster, fullName, newId } from './model.js';
import { checked, choices, field, h, openForm, toast } from './ui.js';

export function rosterPage({ state, team, store, save }) {
  const canEdit = canEditRoster(state.access);
  const players = state.playersByTeam[team.id];
  if (!players) return h('p', { class: 'empty' }, 'Loading the roster…');

  const active = players.filter((p) => p.active).sort(byNumber);
  const inactive = players.filter((p) => !p.active).sort(byNumber);
  const edit = (player) => playerForm({ state, team, store, save, player });

  const card = (p) => h(canEdit ? 'button' : 'div', {
    class: 'player', onclick: canEdit && (() => edit(p)),
    'aria-label': canEdit && `Edit ${fullName(p)}, number ${p.number || 'not set'}`,
  },
  h('span', { class: 'jersey' }, p.number || '–'),
  h('span', { class: 'who' },
    h('span', { class: 'name' }, h('b', {}, p.firstName), p.lastName && ` ${p.lastName}`),
    h('span', { class: 'positions' }, p.positions.map((x) => POSITIONS[x]).join(', ') || 'No position set')));

  return h('section', {},
    h('div', { class: 'page-head' },
      h('div', {},
        h('h1', {}, team.name),
        h('p', { class: 'sub' }, `${active.length} ${active.length === 1 ? 'player' : 'players'}`)),
      canEdit && h('button', { class: 'btn primary', onclick: () => edit() }, 'Add player')),
    active.length
      ? h('div', { class: 'players' }, active.map(card))
      : h('p', { class: 'empty' }, canEdit ? 'No players yet. Add the first one to start this roster.' : 'No players yet.'),
    inactive.length > 0 && h('div', { class: 'inactive' },
      h('h2', {}, 'Not playing right now'),
      h('div', { class: 'players' }, inactive.map(card))));
}

function playerForm({ state, team, store, save, player }) {
  const p = player || { firstName: '', lastName: '', number: '', positions: [], active: true };
  const text = (name, value, extra) =>
    h('input', { type: 'text', name, value, maxlength: 40, autocomplete: 'off', ...extra });
  const visibleTeams = state.teams.filter((t) => state.playersByTeam[t.id]);

  const form = openForm({
    title: player ? `Edit ${p.firstName}` : `Add to ${team.name}`,
    body: [
      h('div', { class: 'row name-row' },
        field('Number', text('number', p.number, { inputmode: 'numeric', maxlength: 2, class: 'number-input' })),
        field('First name', text('firstName', p.firstName, { autocapitalize: 'words' })),
        field('Last name', text('lastName', p.lastName, { autocapitalize: 'words' }))),
      choices('Positions', 'positions',
        Object.entries(POSITIONS).map(([value, label]) => ({ value, label })), p.positions),
      player && visibleTeams.length > 1 && choices('Team', 'team',
        visibleTeams.map((t) => ({ value: t.id, label: t.name })), [team.id], { single: true }),
      player && choices('Status', 'status', [
        { value: 'active', label: 'Playing' },
        { value: 'inactive', label: 'Not playing right now' },
      ], [p.active ? 'active' : 'inactive'], { single: true }),
    ],
    submitLabel: 'Save',
    extraSubmit: !player && 'Save and add another',
    danger: player && {
      label: 'Delete',
      confirm: 'Tap again to delete',
      run: () => save(store.deletePlayer(team.id, p.id), `${p.firstName} was deleted`),
    },
    onSubmit(f, again) {
      const next = {
        id: p.id || newId(),
        firstName: f.elements.firstName.value.trim(),
        lastName: f.elements.lastName.value.trim(),
        number: f.elements.number.value.trim(),
        positions: checked(f, 'positions'),
        active: player ? checked(f, 'status')[0] === 'active' : true,
      };
      const teamId = checked(f, 'team')[0] || team.id;
      if (!next.firstName) return 'Enter a first name.';
      if (!/^\d{0,2}$/.test(next.number)) return 'A jersey number is one or two digits.';
      const clash = next.active && next.number && latest(teamId)
        .find((x) => x.active && x.number === next.number && x.id !== next.id);
      if (clash) return `${fullName(clash)} already wears number ${next.number}.`;

      const moved = teamId !== team.id;
      save(moved ? store.movePlayer(team.id, teamId, next) : store.savePlayer(teamId, next));
      if (moved) toast(`${next.firstName} moved to ${state.teams.find((t) => t.id === teamId).name}`);
      if (again) {
        added.push({ ...next, teamId });
        f.reset();
        f.elements.number.focus();
        toast(`${next.firstName} added`);
      }
      return null;
    },
  });

  // `state` is from when the form opened, so include players added since.
  const added = [];
  const latest = (teamId) =>
    [...(state.playersByTeam[teamId] || []), ...added.filter((x) => x.teamId === teamId)];
  if (!player) form.elements.number.focus();
}
