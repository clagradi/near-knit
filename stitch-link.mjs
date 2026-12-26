/** Public chart identity only. Names, device history and other user data never enter the link. */
const BASE = 'https://clagradi.github.io/near-knit/';
const SKILLS = new Set(['beginner', 'intermediate', 'advanced']);
const THEMES = new Set(['berry', 'pine', 'midnight']);

const validDate = date => typeof date === 'string' && date.length === 10 && /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(Date.parse(`${date}T00:00:00Z`)) && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
const valid = value => typeof value.id === 'string' && /^\d{1,14}$/.test(value.id) && value.id.trim() === value.id && validDate(value.date) &&
  Number.isInteger(value.width) && value.width >= 40 && value.width <= 120 && SKILLS.has(value.skill) && THEMES.has(value.theme);

/** Canonical fragment: #knit=<id>,<ISO date>,<width>,<skill>,<theme>. */
export const stitchLink = (pattern, theme) => {
  const value = { id: pattern?.approach?.id, date: pattern?.approach?.date, width: pattern?.width, skill: pattern?.mapping?.skill, theme };
  if (!valid(value)) throw new TypeError('A valid chart identity, date, width, skill and theme are required');
  return `${BASE}#knit=${value.id},${value.date},${value.width},${value.skill},${value.theme}`;
};

/** Parse only our exact fragment grammar; malformed, extra or encoded fields are rejected. */
export const readStitchLink = hash => {
  if (typeof hash !== 'string' || hash.length > 100) return null;
  const match = /^#knit=(\d{1,14}),(\d{4}-\d{2}-\d{2}),([1-9]\d{1,2}),(beginner|intermediate|advanced),(berry|pine|midnight)$/.exec(hash);
  if (!match || match[0].length !== hash.length) return null;
  const [, id, date, width, skill, theme] = match;
  const value = { id, date, width: Number(width), skill, theme };
  return valid(value) ? value : null;
};
