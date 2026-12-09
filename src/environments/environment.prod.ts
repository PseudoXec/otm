export const environment = {
  production: true,
  apiBaseUrl: 'http://192.168.200.222:5002',
  useMocks: false,
  mockDelayMs: 0,
  /** A request with no answer after this long fails with a "taking too long" error (and a Retry button). */
  requestTimeoutMs: 20000
};
