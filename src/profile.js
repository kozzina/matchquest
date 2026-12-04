// Память директора между играми: ступень сложности и последние сводки уровней.
// Новый день начинается с того места, где игрок остановился, а не с нуля.
// storage — localStorage или его подмена в тестах; любые сбои = чистый профиль.
const KEY = "matchquest.profile.v1";
const RECENT = 10; // сколько последних уровней помнить

export const emptyProfile = () => ({ tier: 0, levels: 0, recent: [] });

export function loadProfile(storage) {
  try {
    const p = JSON.parse(storage.getItem(KEY));
    if (p && Number.isFinite(p.tier) && Array.isArray(p.recent)) return p;
  } catch {}
  return emptyProfile();
}

export function saveProfile(storage, profile) {
  try {
    storage.setItem(KEY, JSON.stringify(profile));
  } catch {}
}

export function clearProfile(storage) {
  try {
    storage.removeItem(KEY);
  } catch {}
}

// Уровень сыгран на ступени tier с итогом summary.
export function recordLevel(profile, tier, summary) {
  return { tier, levels: profile.levels + 1, recent: [...profile.recent, { ...summary, tier }].slice(-RECENT) };
}

// Провалы подряд в конце истории (в т.ч. из прошлой игры).
export function failsAtEnd(recent) {
  let n = 0;
  for (let i = recent.length - 1; i >= 0 && !recent[i].won; i--) n++;
  return n;
}
