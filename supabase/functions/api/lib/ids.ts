import { ApiFailure } from '../errors.ts';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A UUID from a request body, or 400 bad_request naming the field. */
export function readUuid(value: unknown, field: string): string {
  if (typeof value !== 'string' || !UUID.test(value)) {
    throw new ApiFailure('bad_request', `${field} must be a UUID`);
  }
  return value;
}

/**
 * The match id from the path. A malformed id gets the same answer as an unknown match, so the
 * response never says whether a match exists.
 */
export function matchIdParam(raw: string | undefined): string {
  if (!raw || !UUID.test(raw)) throw new ApiFailure('match_not_found');
  return raw;
}
