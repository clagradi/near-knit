/** NASA NeoWs transport. Gateway discovery is the only live credential path. */
export const NASA_SOURCE_URL = 'https://api.nasa.gov/#NeoWs';
const MODES = new Set(['live', 'snapshot', 'published']);

export class AcquisitionError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AcquisitionError';
    this.code = code;
  }
}

export function validateDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(`${date}T00:00:00Z`)) ||
      new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) {
    throw new AcquisitionError('INVALID_DATE', 'Choose a real calendar date in YYYY-MM-DD format.');
  }
  return date;
}

function malformed() {
  throw new AcquisitionError('MALFORMED_DATA', 'NASA returned incomplete or invalid approach data. No nearby-date search was attempted.');
}

function number(value, positive = false) {
  if ((typeof value !== 'number' && typeof value !== 'string') || value === '' ||
      (typeof value === 'string' && !value.trim())) malformed();
  const result = Number(value);
  if (!Number.isFinite(result) || (positive ? result <= 0 : result < 0)) malformed();
  return result;
}

function sourceInfo({ date, retrievedAt, mode }) {
  validateDate(date);
  if (!MODES.has(mode) || typeof retrievedAt !== 'string' || !Number.isFinite(Date.parse(retrievedAt))) malformed();
  return { provider: 'NASA NeoWs', mode, retrievedAt: new Date(retrievedAt).toISOString(), date, url: NASA_SOURCE_URL };
}

/** Discards raw feed links, including every API-key-bearing URL. */
export function normalizeFeed(raw, { date, retrievedAt, mode = 'published' }) {
  const source = sourceInfo({ date, retrievedAt, mode });
  const bucket = raw?.near_earth_objects?.[date];
  if (!Array.isArray(bucket)) malformed();
  const records = [];
  for (const neo of bucket) {
    if (!neo || !Array.isArray(neo.close_approach_data)) malformed();
    for (const approach of neo.close_approach_data) {
      if (!approach || typeof approach.orbiting_body !== 'string') malformed();
      if (approach.orbiting_body !== 'Earth') continue;
      if (approach.close_approach_date !== date) malformed();
      const id = String(neo.id ?? '');
      if (!/^\d+$/.test(id) || typeof neo.name !== 'string' || !neo.name.trim() ||
          neo.name.length > 200 || /[\u0000-\u001f]/.test(neo.name) ||
          typeof neo.is_potentially_hazardous_asteroid !== 'boolean') malformed();
      const diameter = neo.estimated_diameter?.meters;
      const min = number(diameter?.estimated_diameter_min, true);
      const max = number(diameter?.estimated_diameter_max, true);
      if (min > max) malformed();
      records.push({
        id, name: neo.name, date,
        lunarDistance: number(approach.miss_distance?.lunar, true),
        kilometers: number(approach.miss_distance?.kilometers, true),
        velocityKmS: number(approach.relative_velocity?.kilometers_per_second),
        diameterMeters: { min, max },
        hazardous: neo.is_potentially_hazardous_asteroid,
        sourceUrl: `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${id}`,
        source: { ...source },
      });
    }
  }
  return { records, source };
}

/** Validate and project saved records rather than trusting their extra properties. */
export function sanitizeDay(day, { date, mode = day?.source?.mode } = {}) {
  if (!Array.isArray(day?.records)) malformed();
  const source = sourceInfo({ date, mode, retrievedAt: day.source?.retrievedAt });
  const records = day.records.map(record => {
    if (record?.date !== date || !/^\d+$/.test(String(record?.id ?? '')) ||
        typeof record.name !== 'string' || !record.name.trim() || record.name.length > 200 ||
        /[\u0000-\u001f]/.test(record.name) || typeof record.hazardous !== 'boolean') malformed();
    const id = String(record.id);
    const min = number(record.diameterMeters?.min, true);
    const max = number(record.diameterMeters?.max, true);
    if (min > max) malformed();
    return {
      id, name: record.name, date,
      lunarDistance: number(record.lunarDistance, true),
      kilometers: number(record.kilometers, true),
      velocityKmS: number(record.velocityKmS),
      diameterMeters: { min, max }, hazardous: record.hazardous,
      sourceUrl: `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${id}`,
      source: { ...source },
    };
  });
  return { records, source };
}

/** Node-only resolver, dynamically loaded so the rest of this module is browser-portable. */
export async function resolveSpriteConnector() {
  try {
    const { execFile } = await import('node:child_process');
    const output = await new Promise((resolve, reject) => {
      execFile('sprite-env', ['connectors', 'find', 'api.nasa.gov'],
        { timeout: 10_000, maxBuffer: 128 * 1024 },
        (error, stdout) => error ? reject(error) : resolve(stdout));
    });
    return JSON.parse(output);
  } catch {
    throw new AcquisitionError('CONNECTOR_UNAVAILABLE', 'NASA connector discovery is unavailable. Use an explicitly selected published record or saved snapshot.');
  }
}

export function createNasaProvider({ resolveConnector = resolveSpriteConnector, fetchImpl = globalThis.fetch,
  now = () => new Date().toISOString(), timeoutMs = 12_000 } = {}) {
  let connectorPromise;
  async function gateway() {
    connectorPromise ??= Promise.resolve().then(resolveConnector);
    let descriptor;
    try { descriptor = await connectorPromise; }
    catch (error) {
      if (error instanceof AcquisitionError) throw error;
      throw new AcquisitionError('CONNECTOR_UNAVAILABLE', 'NASA connector discovery failed.');
    }
    if (descriptor?.match !== 'connected') {
      throw new AcquisitionError('CONNECTOR_DENIED', 'NASA connector is not connected or access is restricted. No direct API fallback was used.');
    }
    let base;
    try { base = new URL(descriptor.connector?.gateway_base_url); }
    catch { throw new AcquisitionError('INVALID_GATEWAY', 'NASA connector did not supply a valid gateway URL.'); }
    if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password || base.search || base.hash ||
        base.hostname === 'api.nasa.gov' || base.hostname.endsWith('.api.nasa.gov')) {
      throw new AcquisitionError('INVALID_GATEWAY', 'NASA connector did not supply a valid gateway URL.');
    }
    return base.href.replace(/\/$/, '');
  }
  return {
    async fetchDay(date) {
      validateDate(date);
      const base = await gateway();
      // Fixed allowlisted NASA path; callers cannot supply arbitrary endpoints or headers.
      const url = `${base}/neo/rest/v1/feed?start_date=${date}&end_date=${date}`;
      let response;
      try {
        response = await fetchImpl(url, { headers: { Accept: 'application/json' },
          redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
      } catch {
        throw new AcquisitionError('NETWORK_ERROR', 'NASA gateway request failed or timed out. No alternate endpoint was used.');
      }
      if (!response.ok) {
        const code = response.status === 429 ? 'RATE_LIMITED' :
          [401, 403].includes(response.status) ? 'CONNECTOR_DENIED' : 'HTTP_ERROR';
        throw new AcquisitionError(code, code === 'RATE_LIMITED' ?
          'NASA rate limit reached. No nearby-date retry was attempted.' : 'NASA gateway declined the request. No direct API fallback was used.');
      }
      let raw;
      try { raw = await response.json(); } catch { malformed(); }
      return normalizeFeed(raw, { date, retrievedAt: now(), mode: 'live' });
    },
  };
}

/** A published snapshot is explicit offline input; it never silently becomes live. */
export function createPublishedProvider(snapshot) {
  const days = new Map((Array.isArray(snapshot) ? snapshot : [snapshot]).map(day => [day?.source?.date, day]));
  return {
    async fetchDay(date) {
      validateDate(date);
      if (!days.has(date)) throw new AcquisitionError('OFFLINE_DATE_UNAVAILABLE', 'The published data has no record for this date. Select a covered date or the live connector.');
      return sanitizeDay(days.get(date), { date, mode: 'published' });
    },
  };
}
