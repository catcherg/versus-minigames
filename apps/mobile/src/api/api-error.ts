// Pure module: no React Native or Expo imports, so Vitest can run it in Node.
import type { ApiErrorCode } from './types';

/** A failed call to the `api` Edge Function. `network` means no response arrived at all. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode | 'network',
    message: string = code.replaceAll('_', ' '),
  ) {
    super(message);
    this.name = 'ApiError';
  }

  static network(): ApiError {
    return new ApiError(0, 'network', "Can't reach Versus. Check your connection.");
  }
}

/** Turns a non-2xx response body into an ApiError. Unexpected bodies become `internal`. */
export function toApiError(status: number, body: unknown): ApiError {
  if (typeof body === 'object' && body !== null && 'error' in body) {
    const { error } = body as { error: unknown };
    if (typeof error === 'object' && error !== null) {
      const { code, message } = error as Record<string, unknown>;
      if (typeof code === 'string' && typeof message === 'string') {
        // The server only sends codes from the contract (ERROR_STATUS is typed against it).
        return new ApiError(status, code as ApiErrorCode, message);
      }
    }
  }
  return new ApiError(status, 'internal', 'Something went wrong. Please try again.');
}
