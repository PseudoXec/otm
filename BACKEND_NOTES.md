# Victoria MEAP - Backend Integration Specification & API Reference

This document serves as the implementation specification for the future backend development team (or developer) to plug in a real backend API for the **Victoria MEAP (Municipal Educational Assistance Program)** frontend application without requiring rewrites to the Angular client.

---

## 1. Architectural Overview

- **Frontend Framework**: Angular 22 (Standalone Components, Signals Auth State, Functional Route Guards, SCSS).
- **Client Base URL Configurations**:
  - Development: `environment.apiBaseUrl = "http://localhost:3000/api"` in [`src/environments/environment.ts`](file:///c:/otm/src/environments/environment.ts)
  - Production: `environment.apiBaseUrl = "https://api.victoria.gov.ph/api"` in [`src/environments/environment.prod.ts`](file:///c:/otm/src/environments/environment.prod.ts)
- **Authentication Scheme**: Standard HTTP Bearer Token (`Authorization: Bearer <token>`).
  - Pre-configured HTTP Interceptor placeholder: [`src/app/core/interceptors/auth.interceptor.ts`](file:///c:/otm/src/app/core/interceptors/auth.interceptor.ts).
- **Response Format**: JSON.
- **Date Format**: ISO 8601 strings (e.g. `2026-09-10T08:00:00.000Z`) or human-readable formats (e.g. `Sept. 10, 2026`).

---

\1| Endpoint Group | Admin | Staff | Unauthenticated |
| :--- | :---: | :---: | :---: |
| Auth (`/login`, `/register`, `/reset-password`) | Allowed | Allowed | Allowed |
| Auth Verification (`/auth/me`) | Allowed | Allowed | Denied |
| Dashboard Analytics (`/admin/dashboard-stats`) | Full | Read Only | Denied |
| Applicant Ingestion (`POST /applicants`) | Full | Full | Denied |
| Applicant Status Review (`PATCH /applicants/:id/status`) | Full | Read Only | Denied |
| Applicant Deletion (`DELETE /applicants/:id`) | Allowed | Denied | Denied |
| Exam Scheduling (`POST /exams`) | Allowed | Denied | Denied |
| Exam Attendance/Results (`PUT /exams/batches/:id/results`) | Full | Full (Encoding) | Denied |
| Scholar Directory & Timeline (`/scholars`) | Full | Read Only | Denied |
| Payout Cycles & Batches (`/payouts`) | Full | Station Desk | Denied |
| Payout Eligibility Verification | Full | Station Check | Denied |
| Payout Disbursement Release (`/claims/:id/disburse`) | Full | Full (Disbursing) | Denied |
| Staff Shift Summary (`/staff/shift-summary`) | Read Only | Full | Denied |

---

## 3. Authentication & Session Endpoints

### 3.1. `POST /api/auth/login`
- **Method in Client**: `AuthService.login(credentials: LoginRequest)` in [`auth.service.ts`](file:///c:/otm/src/app/core/auth/auth.service.ts)
- **Description**: Authenticates user credentials and issues a JWT token.
- **Request Body**:
  ```json
  {
    "email": "admin@victoria.gov.ph",
    "password": "password123"
  }
  ```
- **Response Body (`200 OK`)**:
  ```json
  {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": "usr-admin-01",
      "name": "Maria Santos",
      "email": "admin@victoria.gov.ph",
      "role": "admin",
      "designation": "MEAP Executive Administrator",
      "avatar": "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150"
    }
  }
  ```
- **Validation & Backend Rules**:
  - `email` and `password` are required.
  - Password minimum length: 6 characters.
  - Rate limiting recommended: max 5 failed attempts per 15 minutes before temporary IP/account lockout.
  - Return `401 Unauthorized` for invalid credentials (`{ "error": "Invalid email or password" }`).

### 3.2. `POST /api/auth/register`
- **Method in Client**: `AuthService.register(payload: RegisterRequest)` in [`auth.service.ts`](file:///c:/otm/src/app/core/auth/auth.service.ts)
- **Description**: Registers a new user/applicant/staff account.
- **Request Body**:
  ```json
  {
    "fullName": "Juan Dela Cruz",
    "email": "applicant@victoria.gov.ph",
    "phone": "+639171234567",
    "password": "SecurePassword123!",
    "confirmPassword": "SecurePassword123!"
  }
  ```
- **Response Body (`201 Created`)**:
  ```json
  {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": "usr-stf-99",
      "name": "Juan Dela Cruz",
      "email": "applicant@victoria.gov.ph",
      "role": "staff",
      "designation": "Intake Staff"
    }
  }
  ```
- **Validation**:
  - New accounts are always created as `role: staff`, `status: pending`; `password` must equal `confirmPassword`.
  - Email uniqueness verification (`409 Conflict` if existing).
  - Password strength validation (min 8 chars, 1 number, 1 special character recommended).

### 3.3. `GET /api/auth/me`
- **Method in Client**: `AuthService.verifySession()` in [`auth.service.ts`](file:///c:/otm/src/app/core/auth/auth.service.ts)
- **Headers**: `Authorization: Bearer <token>`
- **Response Body (`200 OK`)**:
  ```json
  {
    "user": {
      "id": "usr-admin-01",
      "name": "Maria Santos",
      "email": "admin@victoria.gov.ph",
      "role": "admin",
      "designation": "MEAP Executive Administrator"
    }
  }
  ```

### 3.4. `POST /api/auth/reset-password`
- **Method in Client**: `AuthService.resetPassword(email: string)` in [`auth.service.ts`](file:///c:/otm/src/app/core/auth/auth.service.ts)
- **Request Body**: `{ "email": "user@victoria.gov.ph" }`
- **Response Body (`200 OK`)**: `{ "success": true, "message": "Password reset instructions sent." }`

### 3.5. `POST /api/auth/logout`
- **Method in Client**: `AuthService.logout()` in [`auth.service.ts`](file:///c:/otm/src/app/core/auth/auth.service.ts)
- **Headers**: `Authorization: Bearer <token>`
- **Backend Rules**: Invalidate session or blacklist JWT in Redis cache.

---

## 4. Admin & Operational Endpoints

### 4.1. Dashboard Analytics: `GET /api/v1/admin/dashboard-stats`
- **Method in Client**: `AdminDataService.getDashboardStats()` in [`admin-data.service.ts`](file:///c:/otm/src/app/features/dashboard-admin/services/admin-data.service.ts)
- **Query Parameters**: `academicYear` (optional), `semester` (optional)
- **Response Body (`200 OK`)**:
  ```json
  {
    "totalApplicants": 1023,
    "totalActiveScholars": 1023,
    "examPassRates": 98,
    "needsAction": {
      "applicationsAwaitingReview": 50,
      "enrollmentDocsPending": 20,
      "scholarsFlagged": 10,
      "payoutsOnHold": 2
    },
    "barangayDistribution": [
      { "barangay": "Bantog", "count": 307, "percentage": 30, "color": "#f97316" },
      { "barangay": "San Gavino", "count": 256, "percentage": 25, "color": "#60a5fa" },
      { "barangay": "San Vicente", "count": 174, "percentage": 17, "color": "#c084fc" },
      { "barangay": "Santa Lucia", "count": 153, "percentage": 15, "color": "#4ade80" },
      { "barangay": "Maluid", "count": 133, "percentage": 13, "color": "#f87171" }
    ],
    "upcomingExams": [
      { "id": "ue-1", "month": "Sept", "day": "07", "venue": "Bulwagan ng Victoria", "batch": "Batch 1", "assignedCount": 100 },
      { "id": "ue-2", "month": "Sept", "day": "08", "venue": "Bulwagan ng Victoria", "batch": "Batch 2", "assignedCount": 100 },
      { "id": "ue-3", "month": "Sept", "day": "09", "venue": "Bulwagan ng Victoria", "batch": "Batch 3", "assignedCount": 100 }
    ]
  }
  ```

### 4.2. Applicants Listing: `GET /api/v1/applicants`
- **Method in Client**: `AdminDataService.getApplicants(filters)` in [`admin-data.service.ts`](file:///c:/otm/src/app/features/dashboard-admin/services/admin-data.service.ts)
- **Query Parameters**:
  - `barangay`: string (one of the 25 barangays in `src/app/models/barangays.ts`, e.g. `Baculong`, `San Gavino`)
  - `status`: string (e.g. `Pending Review`, `Eligible for Examination`, `Rejected`)
  - `search`: string (filters by applicant name, reference number, or school)
  - `page`: number (pagination support)
  - `limit`: number
- **Response Body (`200 OK`)**:
  ```json
  [
    {
      "id": "app-001",
      "refNo": "APP-00126",
      "name": "Juan Dela Cruz",
      "school": "ABC University",
      "course": "BS ComSci",
      "yearLevel": "1st Year",
      "barangay": "San Gavino",
      "dateApplied": "Sept. 01, 2026",
      "contactNumber": "0912 345 6789",
      "email": "juandelacruz@gmail.com",
      "documentsStatus": "Complete",
      "documents": {
        "reportOfGrade": true,
        "grade12Id": true,
        "goodMoral": true,
        "indigency": true
      },
      "status": "Pending Review"
    }
  ]
  ```

### 4.3. Create Applicant: `POST /api/v1/applicants`
- **Method in Client**: `AdminDataService.createApplicant(payload)` in [`admin-data.service.ts`](file:///c:/otm/src/app/features/dashboard-admin/services/admin-data.service.ts)
- **Request Body**:
  ```json
  {
    "name": "Juan Dela Cruz",
    "school": "ABC University",
    "course": "BS Computer Science",
    "yearLevel": "1st Year",
    "barangay": "San Gavino",
    "contactNumber": "0912 345 6789",
    "email": "applicant@victoria.gov.ph",
    "dateApplied": "Sept. 10, 2026",
    "documents": {
      "reportOfGrade": true,
      "grade12Id": true,
      "goodMoral": true,
      "indigency": true
    },
    "documentsStatus": "Complete",
    "status": "Eligible for Examination"
  }
  ```
- **Backend Rules**: Auto-generate unique reference number (e.g., `APP-00126`). Ensure uploaded files are validated for MIME type (`application/pdf`, `image/jpeg`) and size (<= 5MB).

### 4.4. Update Applicant Status: `PATCH /api/v1/applicants/:id/status`
- **Method in Client**: `AdminDataService.updateApplicantStatus(id, status)` in [`admin-data.service.ts`](file:///c:/otm/src/app/features/dashboard-admin/services/admin-data.service.ts)
- **Request Body**: `{ "status": "Eligible for Examination" }` or `{ "status": "Rejected" }`

### 4.5. Delete Applicant: `DELETE /api/v1/applicants/:id`
- **Method in Client**: `AdminDataService.deleteApplicant(id)` in [`admin-data.service.ts`](file:///c:/otm/src/app/features/dashboard-admin/services/admin-data.service.ts)
- **Authorization**: Restrict to `admin` role only (`403 Forbidden` for staff).

### 4.6. Exam Management Endpoints
- `GET /api/v1/exams`: List scheduled qualifying exams.
- `POST /api/v1/exams`:
  - **Request**: `{ "examName": "Exam SY 2026-2027", "dateScheduled": "2026-09-20", "venue": "Bulwagan ng Victoria", "passingScore": 75 }`
- `GET /api/v1/exams/:examId/batches`: List batches for an exam.
- `GET /api/v1/exams/batches/:batchId/attendees`: List test attendees.
- `PUT /api/v1/exams/batches/:batchId/results`:
  - **Request**:
    ```json
    {
      "attendees": [
        {
          "applicantId": "app-001",
          "applicantName": "Juan Dela Cruz",
          "score": 88,
          "status": "Present",
          "remarks": "Passed"
        }
      ]
    }
    ```
  - **Backend Rule**: Applicants with `remarks: "Passed"` should automatically trigger a background job to promote them to the `Scholars` table.

### 4.7. Scholars Endpoints
- `GET /api/v1/scholars`: Query list with `barangay`, `status`, `search`.
- `GET /api/v1/scholars/:id`: Full profile containing academic history, GWA, compliant documents checklist, and semester timeline array.

### 4.8. Payout Management Endpoints
- `GET /api/v1/payouts`: List fund release cycles.
- `POST /api/v1/payouts`: `{ "payoutName": "Payout SY 2026-2027", "dateStarted": "2026-10-15", "venue": "Bulwagan ng Victoria" }`
- `GET /api/v1/payouts/:payoutId/batches`: Batches under payout cycle.
- `GET /api/v1/payouts/batches/:batchId/claims`: List of scholar claimants.
- `POST /api/v1/payouts/claims/:claimId/verify-eligibility`:
  - **Request**: `{ "reportOfGradePassed": true, "corVerified": true }`
  - **Backend Rule**: Scholar cannot claim stipend unless both Report of Grade and COR are verified as passing.
- `POST /api/v1/payouts/claims/:claimId/disburse`:
  - **Request**: `{ "claimStatus": "Claimed" }`
  - **Backend Rule**: Marks disbursement as complete, timestamps the release, records staff ID, and decrements available batch budget.

---

## 5. Staff Desk Operations Endpoints

### 5.1. `GET /api/v1/staff/shift-summary`
- **Method in Client**: `StaffDataService.getDailyShift()` in [`staff-data.service.ts`](file:///c:/otm/src/app/features/dashboard-staff/services/staff-data.service.ts)
- **Response Body (`200 OK`)**:
  ```json
  {
    "date": "Today, Sept. 10, 2026",
    "stationName": "Victoria Municipal Assistance Desk #2",
    "officerName": "Elena Ramos",
    "applicationsEncoded": 14,
    "documentsVerified": 28,
    "examTakersCheckedIn": 45,
    "payoutClaimsDisbursed": 62
  }
  ```

---

## 6. Recommended Relational Database Schema (PostgreSQL / MySQL)

```sql
-- Users and Authentication
CREATE TABLE users (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  phone VARCHAR(30),
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'staff')),
  designation VARCHAR(150),
  avatar_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Applicants Table
CREATE TABLE applicants (
  id VARCHAR(64) PRIMARY KEY,
  ref_no VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  school VARCHAR(255) NOT NULL,
  course VARCHAR(255) NOT NULL,
  year_level VARCHAR(50) NOT NULL,
  barangay VARCHAR(100) NOT NULL,
  contact_number VARCHAR(50) NOT NULL,
  email VARCHAR(255) NOT NULL,
  date_applied DATE NOT NULL,
  documents_status VARCHAR(20) DEFAULT 'Pending',
  report_of_grade_url TEXT,
  grade12_id_url TEXT,
  good_moral_url TEXT,
  indigency_url TEXT,
  status VARCHAR(50) DEFAULT 'Pending Review',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Exam Schedules & Batches
CREATE TABLE exam_schedules (
  id VARCHAR(64) PRIMARY KEY,
  exam_name VARCHAR(255) NOT NULL,
  date_scheduled DATE NOT NULL,
  venue VARCHAR(255) NOT NULL,
  passing_score NUMERIC(5,2) DEFAULT 75.00,
  status VARCHAR(50) DEFAULT 'Upcoming'
);

CREATE TABLE exam_batches (
  id VARCHAR(64) PRIMARY KEY,
  exam_id VARCHAR(64) REFERENCES exam_schedules(id) ON DELETE CASCADE,
  batch_name VARCHAR(100) NOT NULL,
  time_of_exam VARCHAR(50) NOT NULL,
  venue VARCHAR(255) NOT NULL,
  status VARCHAR(50) DEFAULT 'Assigned'
);

CREATE TABLE exam_attendees (
  id VARCHAR(64) PRIMARY KEY,
  batch_id VARCHAR(64) REFERENCES exam_batches(id) ON DELETE CASCADE,
  applicant_id VARCHAR(64) REFERENCES applicants(id),
  score NUMERIC(5,2),
  status VARCHAR(20) DEFAULT 'Pending', -- 'Present', 'Absent'
  remarks VARCHAR(20) DEFAULT 'Pending' -- 'Passed', 'Failed'
);

-- Scholars & Timeline
CREATE TABLE scholars (
  id VARCHAR(64) PRIMARY KEY,
  applicant_id VARCHAR(64) REFERENCES applicants(id),
  name VARCHAR(255) NOT NULL,
  school VARCHAR(255) NOT NULL,
  course VARCHAR(255) NOT NULL,
  year_level VARCHAR(50) NOT NULL,
  barangay VARCHAR(100) NOT NULL,
  date_started DATE NOT NULL,
  current_gwa NUMERIC(4,2),
  grade_requirement VARCHAR(30) DEFAULT 'Passed',
  status VARCHAR(30) DEFAULT 'Active'
);

CREATE TABLE scholar_timeline (
  id VARCHAR(64) PRIMARY KEY,
  scholar_id VARCHAR(64) REFERENCES scholars(id) ON DELETE CASCADE,
  semester VARCHAR(100) NOT NULL,
  enrollment_status VARCHAR(50) DEFAULT 'Enrolled',
  gwa NUMERIC(4,2),
  gwa_status VARCHAR(20) DEFAULT 'Passed',
  payout_status VARCHAR(20) DEFAULT 'Released'
);

-- Payouts & Claims
CREATE TABLE payout_schedules (
  id VARCHAR(64) PRIMARY KEY,
  payout_name VARCHAR(255) NOT NULL,
  date_started DATE NOT NULL,
  venue VARCHAR(255) NOT NULL,
  status VARCHAR(50) DEFAULT 'Pending'
);

CREATE TABLE payout_batches (
  id VARCHAR(64) PRIMARY KEY,
  payout_id VARCHAR(64) REFERENCES payout_schedules(id) ON DELETE CASCADE,
  batch_name VARCHAR(100) NOT NULL,
  time_of_payout VARCHAR(50) NOT NULL,
  venue VARCHAR(255) NOT NULL,
  status VARCHAR(50) DEFAULT 'Incomplete'
);

CREATE TABLE payout_claims (
  id VARCHAR(64) PRIMARY KEY,
  payout_batch_id VARCHAR(64) REFERENCES payout_batches(id) ON DELETE CASCADE,
  scholar_id VARCHAR(64) REFERENCES scholars(id),
  amount NUMERIC(10,2) DEFAULT 6000.00,
  report_of_grade_passed BOOLEAN DEFAULT false,
  cor_verified BOOLEAN DEFAULT false,
  eligibility_status VARCHAR(30) DEFAULT 'Pending Review',
  claim_status VARCHAR(30) DEFAULT 'Not Claimed',
  disbursed_at TIMESTAMP WITH TIME ZONE,
  disbursed_by_user_id VARCHAR(64) REFERENCES users(id)
);
```

---

## 7. Migration Checklist: Connecting the Real Backend

When you are ready to switch from mock mode to your live server:

1. **Update API Base URL**:
   In `src/environments/environment.ts`, point `apiBaseUrl` to your running backend:
   ```typescript
   export const environment = {
     production: false,
     apiBaseUrl: 'http://localhost:8000/api', // or your backend gateway URL
     mockDelayMs: 0
   };
   ```

2. **Swap Mock Method Bodies for `HttpClient`**:
   Because every mock method in:
   - [`AuthService`](file:///c:/otm/src/app/core/auth/auth.service.ts)
   - [`AdminDataService`](file:///c:/otm/src/app/features/dashboard-admin/services/admin-data.service.ts)
   - [`StaffDataService`](file:///c:/otm/src/app/features/dashboard-staff/services/staff-data.service.ts)
   already returns an `Observable<T>` with the exact response shape, you only need to inject `HttpClient` and replace the `of(...)` calls:
   ```typescript
   // Example for AdminDataService.getApplicants:
   getApplicants(filters?: { barangay?: string; status?: string; search?: string }): Observable<Applicant[]> {
     const params = new HttpParams({ fromObject: filters as any });
     return this.http.get<Applicant[]>(`${environment.apiBaseUrl}/v1/applicants`, { params });
   }
   ```

3. **HTTP Interceptor**:
   [`auth.interceptor.ts`](file:///c:/otm/src/app/core/interceptors/auth.interceptor.ts) is already registered in `app.config.ts`. It will automatically attach the `Authorization: Bearer <token>` header to all outgoing requests.

---

## 10. Update: Application Batches and the Exam → Scholar → Payout chain

The frontend (`AdminDataService`) now implements the whole chain in memory, with validation, as the reference for the real API.

- **Application batch**: name (unique). An applicant always belongs to one batch. A batch can only be deleted when empty.
- **Bulk approve**: approve all *Pending Review* applicants of a batch whose four documents are complete.
- **Exam schedule**: exam name, date, venue, **passing score** (1-100). Status and results status are derived by the server from its batches.
- **Exam batch**: batch name, date, time, venue. **Assign** takes a list of applicant ids (the UI fills it from a whole application batch). Only *Eligible for Examination* applicants who are not already in that exam, are not in another open exam batch, and have not already passed can be assigned.
- **Results** (per attendee): status (Present / Absent) and score. The server sets the remark: score >= passing score = Passed, below = Failed, no score = Pending. A batch is Completed when everyone is Absent or has a score. Applicants who passed become scholars automatically; a result can't be changed once that scholar is in a payout.
- **Scholar**: created from the applicant (name, school, course, year level, barangay, contact, email, application batch, exam name and score). Nothing else is typed in by hand. The server works these out every time a scholar is read:
  - **Documents complied** (still used by the scholars table and the dashboard, no longer shown in the profile): application requirements, ID, good moral and indigency come from the application; report of grade is complied once the latest payout claim has a report of grade file.
  - **Grade requirement**: Passed once the latest payout's report of grade is uploaded, otherwise Under Review. (There is no accept / reject step any more, so Failed is never produced.)
  - **Status**: Active, Completed (every semester released), or **Disqualified**. Disqualified is the only status set by hand: `POST /scholars/:id/disqualify { reason }` (reason required, not allowed for a Completed scholar) and `POST /scholars/:id/reinstate`. The scholar keeps `disqualification: { reason, date }` while tagged. Disqualified scholars can't be assigned to new payouts (only Active ones can).
  - **Timeline**: Application (always Passed), then one row per semester from the scholar's year level (1st Year - 1st Sem ... 4th Year - 2nd Sem). Each row lists its documents as `{ label, ok, file }` (application: the four documents; semester: Report of Grade and COR). A semester is filled by the scholar's next payout claim: Passed when both files are uploaded, Pending otherwise, Upcoming when no payout yet.
- **Document files**: applicants carry `documentFiles` (file name per document) next to the `documents` booleans; a document counts as submitted once it has a file. The UI opens a file in a new tab from `AdminDataService.documentUrl(file)`, which points at `GET {apiBaseUrl}/documents/:file` and is a TODO until the endpoint exists. Change that one method to wire it.
- **Payout schedule**: name, date, venue. Status is derived (Upcoming / In Progress / Completed).
- **Payout batch**: batch name, date, time, venue. **Assign** takes a list of scholar ids (Active scholars not already in that payout). Each assignment creates a claim (amount 6000).
- **Claim** (per scholar in a payout batch): report of grade file, COR file (upload only, no accept / reject), claim status (Claimed / Not Claimed / On Hold). *Claimed* and *On Hold* are only accepted when both files are uploaded. Eligibility is derived: both files uploaded = Eligible, otherwise Pending Review.
- **Dashboard numbers** are all computed from the data above (no placeholders): totals, pass rate, needs-action counts, scholars per barangay, upcoming exam batches.

