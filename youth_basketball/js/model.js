// Shared vocabulary for every part of the app.

export const ROLES = {
  admin: { label: 'Admin', summary: 'Everything, including teams and who has access' },
  coach: { label: 'Coach', summary: 'Edits both rosters' },
  family: { label: 'Player or parent', summary: 'Views only' },
};

export const POSITIONS = {
  PG: 'Point guard',
  SG: 'Shooting guard',
  SF: 'Small forward',
  PF: 'Power forward',
  C: 'Center',
};

// All dark enough for white text.
export const TEAM_COLORS = {
  '#1d4ed8': 'Blue',
  '#b91c1c': 'Red',
  '#15803d': 'Green',
  '#6d28d9': 'Purple',
  '#be185d': 'Pink',
  '#b45309': 'Orange',
  '#0f766e': 'Teal',
  '#27272a': 'Black',
};

// These mirror firestore.rules, which is what actually enforces them.
export const canEditRoster = (access) => access?.role === 'admin' || access?.role === 'coach';
export const canManage = (access) => access?.role === 'admin';
export const canSeeTeam = (access, settings, teamId) =>
  access.role === 'admin' || settings.teamVisibility === 'all' || access.teamIds.includes(teamId);

export const fullName = (p) => [p.firstName, p.lastName].filter(Boolean).join(' ');

export function byNumber(a, b) {
  const n = (p) => (p.number === '' ? 1000 : Number(p.number));
  return n(a) - n(b) || a.number.length - b.number.length || fullName(a).localeCompare(fullName(b));
}

export const byName = (a, b) => (a.name || a.email).localeCompare(b.name || b.email);

export const newId = () => crypto.randomUUID();
