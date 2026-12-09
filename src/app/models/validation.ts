/** Formats and limits shared by the forms and the mock server, so both always agree. */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PH_MOBILE_RE = /^(\+63|63|0)9\d{9}$/;
export const isValidPhone = (v: string): boolean => PH_MOBILE_RE.test(v.replace(/[\s\-()]/g, ''));

/** Field limits for the Scholarship forms. */
export const SCHOLAR_LIMITS = {
  applicantName: 80,
  personName: 100,
  suffix: 32,
  school: 100,
  course: 80,
  phone: 20,
  email: 100,
  batchName: 60,
  venue: 100,
  examName: 100,
  payoutName: 100,
  reason: 300
} as const;
