import { Applicant, ApplicantDocKey, ApplicantInput } from '../models/scholarship.models';

/**
 * Everything that depends on the backend's MEAP applicant contract lives here
 * (/api/Otm/meap/applicants). Fix an assumption in this file, not in the screens.
 */
export const APPLICANTS_PATH = '/api/Otm/meap/applicants';

export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  pageNumber: number;
  totalPages: number;
  hasNextPage: boolean;
}

export interface MeapApplicantDto {
  id: number;
  citizenId: number;
  examBatchId: number;
  firstName: string;
  middleName: string | null;
  lastName: string;
  suffixName: string | null;
  birthDate: string;
  gender: string;
  school: string;
  course: string;
  yearLevel: string;
  barangay: string;
  dateApplied: string | null;
  status: string;
  contactNumber: string;
  email: string;
  statusRemarks: string | null;
  rejectReason: string | null;
  notes: string | null;
  examResult: number;
  examTotal: number;
}

/**
 * ASSUMPTION: the spec only says `status` is a string. These are the values from the requirements sheet.
 * "Passed" / "Failed" are treated as an eligible applicant who sat the exam.
 */
export const APPLICANT_STATUS = {
  pending: 'Pending Review',
  eligible: 'Eligible for Examination',
  rejected: 'Rejected'
} as const;

export function statusFromApi(raw: string): Applicant['status'] {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'eligible for examination':
    case 'passed':
    case 'failed':
      return 'Eligible for Examination';
    case 'rejected':
      return 'Rejected';
    default:
      return 'Pending Review';
  }
}

export function resultFromApi(raw: string): Applicant['examResult'] {
  const s = (raw ?? '').trim().toLowerCase();
  return s === 'passed' ? 'Passed' : s === 'failed' ? 'Failed' : undefined;
}

export const refNoOf = (id: number) => `APP-${String(id).padStart(4, '0')}`;

/** "2026-12-09T00:00:00" -> "Dec 09, 2026" (the label the tables show). */
export function dateLabel(iso: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}

/* ── Documents ──
 * TEMPORARY: the API has no place for applicant documents yet. Until the file endpoints exist, the file
 * names picked in the form are kept in this browser only (so the screens keep working while testing).
 * Delete this block, and read `documents` / `documentFiles` from the API, once the endpoints are live. */
type DocFiles = Partial<Record<ApplicantDocKey, string>>;
const DOC_STORE = 'otm.applicantDocs';
const readDocs = (): Record<string, DocFiles> => {
  try { return JSON.parse(localStorage.getItem(DOC_STORE) ?? '{}'); } catch { return {}; }
};
export const docFilesOf = (id: string | number): DocFiles => readDocs()[String(id)] ?? {};
export function saveDocFiles(id: string | number, files: DocFiles): void {
  try {
    const all = readDocs();
    if (Object.keys(files).length) all[String(id)] = files; else delete all[String(id)];
    localStorage.setItem(DOC_STORE, JSON.stringify(all));
  } catch { /* storage blocked: documents simply are not remembered */ }
}

export function toApplicant(d: MeapApplicantDto): Applicant {
  const files = docFilesOf(d.id);
  const has = (k: ApplicantDocKey) => !!files[k];
  const docs = {
    reportOfGrade: has('reportOfGrade'), grade12Id: has('grade12Id'),
    goodMoral: has('goodMoral'), indigency: has('indigency')
  };
  return {
    id: String(d.id),
    refNo: refNoOf(d.id),
    firstName: d.firstName, middleName: d.middleName ?? '', lastName: d.lastName, suffixName: d.suffixName ?? '',
    name: [d.firstName, d.middleName, d.lastName, d.suffixName].filter(Boolean).join(' '),
    birthDate: (d.birthDate ?? '').slice(0, 10),
    gender: d.gender, yearLevel: d.yearLevel,
    school: d.school, course: d.course, barangay: d.barangay,
    dateApplied: dateLabel(d.dateApplied),
    contactNumber: d.contactNumber, email: d.email,
    documents: docs, documentFiles: files,
    documentsStatus: Object.values(docs).every(Boolean) ? 'Complete' : 'Incomplete',
    status: statusFromApi(d.status),
    notes: d.notes ?? undefined,
    examResult: resultFromApi(d.status),
    examBatchId: d.examBatchId ? String(d.examBatchId) : ''
  };
}

/** The editable form fields as the API names them. */
export function toApiFields(i: Partial<ApplicantInput>): Partial<MeapApplicantDto> {
  const out: Partial<MeapApplicantDto> = {};
  const copy = <K extends keyof MeapApplicantDto>(k: K, v: MeapApplicantDto[K] | undefined) => { if (v !== undefined) out[k] = v; };
  copy('firstName', i.firstName?.trim());
  copy('middleName', i.middleName === undefined ? undefined : i.middleName.trim() || null);
  copy('lastName', i.lastName?.trim());
  copy('suffixName', i.suffixName === undefined ? undefined : i.suffixName.trim() || null);
  copy('birthDate', i.birthDate);
  copy('gender', i.gender);
  copy('school', i.school?.trim());
  copy('course', i.course?.trim());
  copy('yearLevel', i.yearLevel);
  copy('barangay', i.barangay);
  copy('dateApplied', i.dateApplied ? `${i.dateApplied}T00:00:00` : undefined);
  copy('contactNumber', i.contactNumber?.trim());
  copy('email', i.email?.trim());
  return out;
}
