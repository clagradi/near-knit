import { AcquisitionError, sanitizeDay, validateDate } from './nasa.mjs';

const SKILLS = new Set(['beginner', 'intermediate', 'advanced']);
const compare = (a, b) => a.lunarDistance - b.lunarDistance || a.id.localeCompare(b.id) || a.date.localeCompare(b.date);

// A numbered object can appear twice under different catalog IDs in one feed.
// Require the full provisional designation, same day and nearly identical distance.
// The original feed stays intact. The UI can still open an exact older ID by link.
export function distinctVisitors(records) {
  const groups=[];
  for(const record of [...records].sort(compare)){
    const match=/^(?:(\d+) )?\((\d{4} [A-Z]{2}\d*)\)$/.exec(record.name);
    const group=match && groups.find(g=>g.designation===match[2] && g.record.date===record.date &&
      Math.abs(g.record.lunarDistance-record.lunarDistance)<.001 && (!g.number||!match[1]||match[1]===g.number));
    if(!group){
      groups.push({record,designation:match?.[2],number:match?.[1],aliases:[]});
    } else if(!group.number && match[1]) {
      group.aliases.push(group.record);group.record=record;group.number=match[1];
    } else group.aliases.push(record);
  }
  return groups.map(g=>g.aliases.length ? {...g.record,aliases:g.aliases} : g.record).sort(compare);
}

function offsetDate(date, offset) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
}

function configFrom(input) {
  const date = validateDate(input?.date);
  const skill = input.skill ?? 'beginner';
  const width = input.width ?? 64;
  if (!SKILLS.has(skill) || !Number.isInteger(width) || width < 40 || width > 120) {
    throw new AcquisitionError('INVALID_PREFERENCES', 'Choose beginner, intermediate or advanced and a whole stitch width from 40 to 120.');
  }
  for (const key of ['allowNearbyDates', 'reuseSnapshot', 'saveSnapshot']) {
    if (input[key] !== undefined && typeof input[key] !== 'boolean') {
      throw new AcquisitionError('INVALID_PREFERENCES', `${key} must be an explicit boolean.`);
    }
  }
  if (input.history !== undefined && !Array.isArray(input.history)) {
    throw new AcquisitionError('INVALID_PREFERENCES', 'Local history must be a list of asteroid IDs or objects with an id.');
  }
  return { date, skill, width, allowNearbyDates: input.allowNearbyDates === true,
    reuseSnapshot: input.reuseSnapshot === true, saveSnapshot: input.saveSnapshot === true,
    history: new Set((input.history ?? []).map(item => String(typeof item === 'object' && item ? item.id : item))) };
}

/** One bounded personal-agent run: at most seven day requests, never a daemon. */
export async function runAgent(input, { provider, snapshots = new Map() } = {}) {
  const audit = [];
  const fallbacks = [];
  let config;
  let candidates = [];
  let source = null;
  const output = (status, extra = {}) => ({ status, selected: null, candidates, plan: null,
    audit, fallbacks, source, ...extra });
  try {
    config = configFrom(input);
    audit.push({ step: 'plan', message: `Seek an Earth approach on ${config.date}; rank by smallest lunar distance; adapt to ${config.skill}, ${config.width} stitches.` });
    async function acquire(date) {
      let day;
      if (config.reuseSnapshot && snapshots.has(date)) {
        day = sanitizeDay(snapshots.get(date), { date, mode: 'snapshot' });
        audit.push({ step: 'snapshot', date, message: 'Reused an explicitly opted-in local snapshot; no live request for this date.' });
        fallbacks.push({ type: 'snapshot', date, message: 'Saved observations reused; not live NASA data.' });
      } else {
        if (typeof provider?.fetchDay !== 'function') {
          throw new AcquisitionError('PROVIDER_REQUIRED', 'Select a published dataset or configure the NASA connector.');
        }
        audit.push({ step: 'acquire', date, message: 'Requesting one date from the selected provider.' });
        day = sanitizeDay(await provider.fetchDay(date), { date });
        if (config.saveSnapshot) snapshots.set(date, structuredClone(day));
      }
      source = day.source;
      audit.push({ step: 'observe', date, count: day.records.length, mode: day.source.mode,
        message: `${day.records.length} valid Earth approach records; source mode: ${day.source.mode}.` });
      return day.records;
    }
    candidates = await acquire(config.date);
    if (!candidates.length && config.allowNearbyDates) {
      audit.push({ step: 'recover', message: 'The requested date is empty. Nearby search is explicitly allowed, bounded to ±3 days.' });
      for (let distance = 1; distance <= 3; distance++) {
        const before = offsetDate(config.date, -distance);
        const after = offsetDate(config.date, distance);
        const pair = [...await acquire(before), ...await acquire(after)];
        if (pair.length) {
          candidates = pair;
          fallbacks.push({ type: 'nearby-date', requestedDate: config.date, distanceDays: distance,
            message: `No Earth approach on the requested date. Using the nearest available date distance, ${distance} day(s).` });
          break;
        }
      }
    }
    if (!candidates.length) {
      audit.push({ step: 'stop', message: config.allowNearbyDates ? 'No Earth approach found within the allowed ±3-day window.' : 'No Earth approach on this date; nearby search was not authorized.' });
      return output('no-match', { reason: 'NO_APPROACH' });
    }
    candidates = distinctVisitors(candidates);
    for(const record of candidates) if(record.aliases?.length) {
      audit.push({step:'group',message:`Grouped ${record.aliases.map(r=>r.id).join(', ')} with ${record.name} for this approach. Both IDs identify one visitor.`});
    }
    const made=record=>config.history.has(record.id)||record.aliases?.some(alias=>config.history.has(alias.id));
    const unseen = candidates.filter(record => !made(record));
    if (!unseen.length) {
      audit.push({ step: 'stop', message: 'Every candidate in this date window is already in local made-history. No duplicate gift selected.' });
      return output('no-match', { reason: 'ALREADY_MADE' });
    }
    const selected = unseen[0];
    source = selected.source;
    const reasons = [
      selected.date === config.date ? 'The approach matches the requested date exactly.' :
        `The date changed from ${config.date} to ${selected.date} under your explicit nearby-date permission.`,
      `Closest unused Earth approach in the nearest eligible date group: ${selected.lunarDistance} lunar distances.`,
      `Pattern brief uses ${config.width} stitches and ${config.skill} technique limits.`,
    ];
    const skipped = candidates.filter(made);
    if (skipped.length) {
      const message = `Skipped ${skipped.length} already-made asteroid ID(s) from local history; selected another on the eligible date.`;
      reasons.push(message);
      fallbacks.push({ type: 'history', skippedIds: [...new Set(skipped.flatMap(r=>[r,...(r.aliases??[])]).map(r=>r.id).filter(id=>config.history.has(id)))], message });
    }
    const designBrief = config.skill === 'beginner' ?
      'Two-color, readable asteroid silhouette with short floats or explicit catch points; no shaping in the chart.' :
      config.skill === 'intermediate' ? 'Two-color asteroid and orbital accents; keep stranded floats catchable.' :
        'Two-color asteroid field with denser orbital accents; annotate all long-float catches.';
    const plan = { requestedDate: config.date, selectedDate: selected.date, skill: config.skill,
      width: config.width, designBrief, reasons,
      steps: ['Acquire and validate NASA approach records.', 'Rank eligible Earth approaches by lunar distance.',
        'Avoid previously made asteroid IDs.', 'Map the selected measurements into a knitting chart.',
        'Check stitch width and float constraints before exporting.'] };
    audit.push({ step: 'select', id: selected.id, date: selected.date, message: reasons[1] });
    audit.push({ step: 'adapt', message: designBrief });
    return output('ready', { selected, plan });
  } catch (error) {
    // Never echo raw network errors, gateway URLs, command stderr, or untrusted payloads.
    const trusted = error instanceof AcquisitionError;
    const code = trusted ? error.code : 'ACQUISITION_FAILED';
    const message = trusted ? error.message : 'Acquisition failed. No alternative endpoint or date was used after the error.';
    audit.push({ step: 'stop', code, message });
    return output('blocked', { reason: code, error: { code, message } });
  }
}
