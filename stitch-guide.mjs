// Counts are always in working order. Chart X is zero-based, seen from the front.
export const GUIDE_KEY = 'near-knit-bookmark-v1';
export const yarnNames = {
  berry: ['cranberry', 'ivory'],
  pine: ['pine', 'ivory'],
  midnight: ['midnight', 'warm lemon'],
};
export function stepsForRow(row) {
  const size = row.stitches.length;
  const byEnd = new Map(row.catches.map(c => [c.afterStitch, c.carriedColor]));
  const steps = [];
  let start = 1;
  for (let end = 1; end <= size; end++) {
    const yarn = row.stitches[end - 1];
    // Single-yarn stretches have counting breaks every ten. These are never catches.
    if (end < size && row.stitches[end] === yarn && !byEnd.has(end) && end - start < 9) continue;
    steps.push({
      start, end, size: end - start + 1, yarn, catchYarn: byEnd.get(end) ?? null,
      startX: row.side === 'RS' ? size - start : start - 1,
      endX: row.side === 'RS' ? size - end : end - 1,
    });
    start = end + 1;
  }
  return steps;
}

export function marker(pattern, row = 1, group = 0) {
  const line = pattern.rows[row - 1];
  if (!Number.isInteger(row) || !line || !Number.isInteger(group) || group < 0) return null;
  const steps = stepsForRow(line);
  if (group > steps.length || (group === steps.length && row < pattern.height)) return null;
  const finished = group === steps.length;
  const current = steps[group] ?? null;
  const next = steps[group + 1] ?? null;
  return { row, group, steps, current, next, line, finished,
    worked: current ? current.start - 1 : pattern.width,
    completed: (row - 1) * pattern.width + (current ? current.start - 1 : pattern.width) };
}

export function advance(pattern, position, direction) {
  const { row, group, steps, finished } = position;
  if (direction === -1) {
    if (group > 0) return marker(pattern, row, group - 1);
    if (row === 1) return position;
    return marker(pattern, row - 1, stepsForRow(pattern.rows[row - 2]).length - 1);
  }
  if (direction !== 1) throw new RangeError('Choose the previous or next group');
  if (finished) return position;
  if (group + 1 === steps.length && row < pattern.height) return marker(pattern, row + 1);
  return marker(pattern, row, group + 1);
}

export const signature = pattern => [pattern.approach.date, pattern.approach.id, pattern.width, pattern.mapping.skill].join('/');
export const bookmark = (pattern, position, theme) => ({
  id: String(pattern.approach.id), date: pattern.approach.date, width: pattern.width,
  skill: pattern.mapping.skill, theme, row: position.row, group: position.group,
});

export function readBookmark(raw, days, makePattern) {
  try {
    const data = JSON.parse(raw);
    if (!data || !Object.hasOwn(yarnNames, data.theme) || typeof data.theme !== 'string' ||
      typeof data.skill !== 'string' || typeof data.id !== 'string' || !Number.isInteger(data.width) ||
      !Number.isInteger(data.row) || !Number.isInteger(data.group)) return null;
    const day = days.find(d => d.source.date === data.date);
    const record = day?.records.find(r => r.id === data.id && r.date === data.date);
    if (!record) return null;
    const pattern = makePattern(record, { width:data.width, skill:data.skill });
    const pos = marker(pattern, data.row, data.group);
    return pos && { ...bookmark(pattern, pos, data.theme), name:record.name, key:signature(pattern) };
  } catch { return null; }
}

export function swatchSize(pattern, stitches, rows) {
  if (![stitches,rows].every(n => Number.isFinite(n) && n >= 4 && n <= 120)) return null;
  return { width:pattern.width * 10 / stitches, height:pattern.height * 10 / rows, aspect:stitches / rows };
}
