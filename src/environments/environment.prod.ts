export const environment = {
  production: true,
  apiBaseUrl: 'http://192.168.200.222:5002',
  useMocks: true,
  /** Paths that always hit the real API, even while useMocks is true (modules are moved over one at a time). */
  livePaths: ['/api/Auth', '/api/Otm', '/api/Notification', '/api/RoleEdit', '/api/ActivityStream'],
  mockDelayMs: 0,
  /** A request with no answer after this long fails with a "taking too long" error (and a Retry button). */
  requestTimeoutMs: 20000
};
