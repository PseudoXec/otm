import { Applicant, ExamAttendee } from '../models/scholarship.models';
import { ScholarshipEngine } from './scholarship.engine';

const label = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return label(d);
};

const BARANGAYS = ['San Gavino', 'Poblacion', 'San Vicente', 'Cut-cut', 'Mabini', 'Maluid'];
const SCHOOLS = ['Victoria National High School', 'Tarlac National High School', 'Victoria Central School', 'Victoria Integrated School'];
const FIRST = ['Ana', 'Ben', 'Carla', 'Dan', 'Elena', 'Felix', 'Gina', 'Hugo', 'Ivy', 'Jon', 'Kara', 'Leo', 'Mia', 'Nico', 'Olga', 'Paolo', 'Quin', 'Rina', 'Sam', 'Tess'];
const LAST = ['Santos', 'Reyes', 'Cruz', 'Bautista', 'Ramos', 'Garcia', 'Mendoza', 'Flores', 'Aquino', 'Castillo', 'Navarro', 'Villanueva'];

/**
 * Fills the engine with a realistic chain (62 applicants, 2 exams, scholars, a payout) so lists, paging,
 * filters and the dashboard can be tested with more than a handful of rows. Built with the engine's own
 * methods, so every rule is applied exactly as it would be for real data.
 */
export function seedScholarship(e: ScholarshipEngine): void {
  const plan: [string, number][] = [['Batch 1', 30], ['Batch 2', 20], ['Batch 3', 12]];
  let n = 0;
  const batchIds: string[] = [];
  plan.forEach(([name, count], bi) => {
    const batch = e.createApplicantBatch(name);
    batchIds.push(batch.id);
    for (let i = 0; i < count; i++, n++) {
      const complete = i % 5 !== 4;
      const fullName = `${FIRST[n % FIRST.length]} ${LAST[(n * 7) % LAST.length]}`;
      const payload: Omit<Applicant, 'id' | 'refNo' | 'batchName' | 'examResult' | 'scholarId'> = {
        batchId: batch.id,
        name: fullName,
        school: SCHOOLS[n % SCHOOLS.length],
        barangay: BARANGAYS[n % BARANGAYS.length],
        dateApplied: inDays(-60 + n),
        contactNumber: `0917${String(1000000 + n * 7919).slice(0, 7)}`,
        email: `applicant${n + 1}@example.com`,
        documentsStatus: complete ? 'Complete' : 'Incomplete',
        documents: { reportOfGrade: complete, grade12Id: complete, goodMoral: complete, indigency: complete },
        documentFiles: complete ? { reportOfGrade: 'grades.pdf', grade12Id: 'id.pdf', goodMoral: 'moral.pdf', indigency: 'indigency.pdf' } : undefined,
        status: 'Pending Review'
      };
      e.createApplicant(payload);
    }
    if (bi < 2) e.approveCompleteInBatch(batch.id); // Batch 3 stays pending review
  });

  // Exam 1: finished. Everyone approved from Batch 1 sat it, in two rooms, and the passers became scholars
  const exam1 = e.createExamSchedule({ examName: 'Scholarship Qualifying Exam', dateScheduled: inDays(-30), timeOfExam: '8:00 AM', venue: 'Municipal Gym', passingScore: 75 });
  const eligible1 = e.getEligibleForExam(exam1.id).filter((a) => a.batchId === batchIds[0]);
  const half = Math.ceil(eligible1.length / 2);
  [eligible1.slice(0, half), eligible1.slice(half)].forEach((group, i) => {
    e.assignApplicantsToExam(exam1.id, group.map((a) => a.id), `Room ${101 + i}`);
  });
  const attendees: ExamAttendee[] = e.getExamAttendees(exam1.id);
  attendees.forEach((a, k) => {
    if (k % 9 === 8) a.status = 'Absent';
    else {
      a.status = 'Present';
      a.score = 55 + ((k * 11) % 41); // 55..95, some below the 75 passing score
    }
  });
  e.saveExamResults(exam1.id, attendees);

  // Exam 2: coming up, with Batch 2 assigned to one room
  const exam2 = e.createExamSchedule({ examName: 'Second Qualifying Exam', dateScheduled: inDays(21), timeOfExam: '8:00 AM', venue: 'Provincial Hall', passingScore: 75 });
  const eligible2 = e.getEligibleForExam(exam2.id).filter((a) => a.batchId === batchIds[1]);
  e.assignApplicantsToExam(exam2.id, eligible2.map((a) => a.id), 'Room 201');

  // A payout with some scholars assigned, a few already claimed
  const payout = e.createPayoutSchedule({ payoutName: '1st Semester Payout', dateStarted: inDays(7), timeOfPayout: '9:00 AM', venue: 'Municipal Hall' });
  const scholars = e.getEligibleScholarsForPayout(payout.id);
  if (scholars.length) {
    e.assignScholarsToPayout(payout.id, scholars.slice(0, 10).map((s) => s.id));
    const claims = e.getPayoutClaims(payout.id);
    claims.slice(0, 4).forEach((c) => {
      c.reportOfGradeFile = 'report-of-grade.pdf';
      c.corFile = 'cor.pdf';
      c.claimStatus = 'Claimed';
    });
    e.savePayoutClaims(payout.id, claims);
  }
}
