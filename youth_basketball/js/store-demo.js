// Demo version of the data store: made-up players, kept in this browser only.
// It has the same interface as store-firebase.js.
import { newId } from './model.js';

const KEY = 'youth-basketball-demo-v1';

const player = (number, firstName, lastName, ...positions) =>
  ({ id: newId(), number, firstName, lastName, positions, active: true });

const sample = () => ({
  role: 'admin',
  settings: { teamVisibility: 'all' },
  teams: [
    { id: 'team-1', name: 'Team One', color: '#1d4ed8', order: 0 },
    { id: 'team-2', name: 'Team Two', color: '#b91c1c', order: 1 },
  ],
  playersByTeam: {
    'team-1': [
      player('3', 'Wren', 'Maple', 'PG'),
      player('5', 'Juniper', 'Finch', 'PG', 'SG'),
      player('10', 'Hazel', 'Brook', 'SG'),
      player('12', 'Clover', 'Heron', 'SF'),
      player('14', 'Ivy', 'Stone', 'SF', 'PF'),
      player('21', 'Marigold', 'Lake', 'PF'),
      player('23', 'Fern', 'Sparrow', 'PF', 'C'),
      player('33', 'Willow', 'Ridge', 'C'),
    ],
    'team-2': [
      player('0', 'Poppy', 'Vale', 'PG'),
      player('4', 'Laurel', 'Wing', 'SG'),
      player('11', 'Sage', 'River', 'SG', 'SF'),
      player('15', 'Olive', 'Crane', 'SF'),
      player('22', 'Dahlia', 'Reed', 'PF'),
      player('30', 'Linden', 'Shore', 'C'),
      player('44', 'Aspen', 'Dove', 'PF', 'C'),
    ],
  },
  people: [
    { email: 'admin@example.com', name: 'Sample Admin', role: 'admin', teamIds: ['team-1', 'team-2'] },
    { email: 'coach@example.com', name: 'Sample Coach', role: 'coach', teamIds: ['team-1'] },
    { email: 'parent@example.com', name: 'Sample Parent', role: 'family', teamIds: ['team-2'] },
  ],
});

export function createStore(onChange) {
  let data;
  try {
    data = JSON.parse(localStorage.getItem(KEY)) || sample();
  } catch {
    data = sample();
  }

  const publish = () => {
    const me = data.people.find((p) => p.role === data.role) || { name: 'Sample', teamIds: [] };
    onChange({
      status: 'ready',
      demo: true,
      user: { email: me.email || '' },
      access: { ...me, role: data.role },
      settings: data.settings,
      teams: [...data.teams].sort((a, b) => a.order - b.order),
      playersByTeam: data.playersByTeam,
      people: data.role === 'admin' ? data.people : [],
    });
  };
  const change = async (edit) => {
    edit();
    localStorage.setItem(KEY, JSON.stringify(data));
    publish();
  };
  const upsert = (list, item, key = 'id') => {
    const i = list.findIndex((x) => x[key] === item[key]);
    if (i < 0) list.push(item);
    else list[i] = item;
  };
  const without = (teamId, id) => {
    data.playersByTeam[teamId] = data.playersByTeam[teamId].filter((p) => p.id !== id);
  };

  queueMicrotask(publish);
  return {
    setDemoRole: (role) => change(() => { data.role = role; }),
    resetDemo: () => change(() => { data = sample(); }),
    savePlayer: (teamId, p) => change(() => upsert((data.playersByTeam[teamId] ??= []), p)),
    movePlayer: (from, to, p) => change(() => {
      without(from, p.id);
      upsert((data.playersByTeam[to] ??= []), p);
    }),
    deletePlayer: (teamId, id) => change(() => without(teamId, id)),
    saveTeams: (teams) => change(() => teams.forEach((t) => upsert(data.teams, t))),
    savePerson: (person) => change(() => upsert(data.people, person, 'email')),
    deletePerson: (email) => change(() => { data.people = data.people.filter((p) => p.email !== email); }),
    saveSettings: (settings) => change(() => { data.settings = settings; }),
  };
}
