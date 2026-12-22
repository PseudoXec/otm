export const environment = {
  production: false,
  /** Only place the API URL lives. Point this at the live gateway when the backend is ready. */
  apiBaseUrl: 'http://192.168.200.222:5002',
  /** true = the mock interceptor answers every API call (in-memory, resets on reload). Set to false to hit apiBaseUrl for real. */
  useMocks: true,
  /** Paths that always hit the real API, even while useMocks is true (modules are moved over one at a time). */
  livePaths: ['/api/Auth', '/api/Otm', '/api/Notification', '/api/RoleEdit', '/api/ActivityStream'],
  /** Simulated network latency for mock responses (ms). */
  mockDelayMs: 0,
  /** A request with no answer after this long fails with a "taking too long" error (and a Retry button). */
  requestTimeoutMs: 15000
};
