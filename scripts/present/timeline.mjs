/**
 * Timing rules of a presentation. Pure functions of a record and the current time.
 *
 * All times are milliseconds on the Foundry server clock (`game.time.serverTime`), which every
 * client keeps synchronized. That clock counts from the launch of the world, so a record that was
 * saved during an earlier launch is detected by {@link isStale} and ignored.
 */

/** A record this far in the future (server clock) can only come from an earlier world launch. */
export const STALE_FUTURE_SLACK_MS = 5000;

/** Largest disagreement between wall-clock and server-clock elapsed time before a record is stale. */
export const STALE_WALL_TOLERANCE_MS = 10 * 60 * 1000;

/** Videos have no known length, so their records expire after this long as a safety net. */
export const MEDIA_MAX_AGE_MS = 6 * 60 * 60 * 1000;

/**
 * A timed presentation is an image with a finite show duration.
 * Infinite images stay until closed, videos run for their own length.
 * @param {{mediaType: string, infinite: boolean}} record
 * @returns {boolean}
 */
export function isTimed(record) {
  return record.mediaType === "image" && !record.infinite;
}

/**
 * Server time at which the fade-out of a timed presentation begins.
 * @param {{startedAt: number, fadeMs: number, durationMs: number}} record
 * @returns {number}
 */
export function holdEndAt(record) {
  return record.startedAt + record.fadeMs + record.durationMs;
}

/**
 * Server time at which a timed presentation has fully faded out, or null if it has no fixed end.
 * @param {{mediaType: string, infinite: boolean, startedAt: number, fadeMs: number, durationMs: number}} record
 * @returns {number|null}
 */
export function endAt(record) {
  return isTimed(record) ? holdEndAt(record) + record.fadeMs : null;
}

/**
 * Whether a record has run its course and must no longer be shown.
 * @param {object} record
 * @param {number} now  Server time
 * @returns {boolean}
 */
export function isExpired(record, now) {
  if (isTimed(record)) return now >= endAt(record);
  if (record.mediaType !== "image") return now - record.startedAt > MEDIA_MAX_AGE_MS;
  return false;
}

/**
 * Whether a record was saved during an earlier launch of the world (or is otherwise inconsistent).
 * Server time restarts from zero with every launch, so the start time of an old record can lie in the
 * future, or its server-clock age no longer matches its wall-clock age.
 * @param {{startedAt: number, wallStart: number}} record
 * @param {number} nowServer  `game.time.serverTime`
 * @param {number} nowWall    `Date.now()`
 * @returns {boolean}
 */
export function isStale(record, nowServer, nowWall) {
  const elapsedServer = nowServer - record.startedAt;
  if (elapsedServer < -STALE_FUTURE_SLACK_MS) return true;
  const elapsedWall = nowWall - record.wallStart;
  return Math.abs(elapsedWall - elapsedServer) > STALE_WALL_TOLERANCE_MS;
}

/**
 * Choose which record is shown when several users have one: the most recently started wins.
 * @template {{startedAt: number, id: string}} T
 * @param {T[]} records
 * @returns {T|null}
 */
export function pickWinner(records) {
  let winner = null;
  for (const record of records) {
    if (!winner || record.startedAt > winner.startedAt || (record.startedAt === winner.startedAt && record.id > winner.id)) {
      winner = record;
    }
  }
  return winner;
}
