import { describe, expect, it } from 'vitest';

import { ApiError, toApiError } from './api-error';

describe('toApiError', () => {
  it('keeps the status, code and message of an API error body', () => {
    const error = toApiError(409, { error: { code: 'username_taken', message: 'username taken' } });
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(409);
    expect(error.code).toBe('username_taken');
    expect(error.message).toBe('username taken');
  });

  it('treats anything that is not an API error body as internal', () => {
    const bodies: unknown[] = [
      null,
      'Bad Gateway',
      42,
      {},
      { error: 'boom' },
      { error: { code: 7, message: 'x' } },
      { error: { code: 'username_taken' } },
    ];
    for (const body of bodies) {
      const error = toApiError(502, body);
      expect(error.status).toBe(502);
      expect(error.code).toBe('internal');
    }
  });

  it('ApiError.network has status 0 and code network', () => {
    const error = ApiError.network();
    expect(error.status).toBe(0);
    expect(error.code).toBe('network');
  });
});
