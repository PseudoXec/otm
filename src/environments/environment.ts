export const environment = {
  production: false,
  /** Only place the API URL lives. Point this at the live gateway when the backend is ready. */
  apiBaseUrl: 'http://192.168.200.222:5002',
  /** A request with no answer after this long fails with a "taking too long" error (and a Retry button). */
  requestTimeoutMs: 15000
};
