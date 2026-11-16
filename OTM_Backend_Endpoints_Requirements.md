<div align="center">

# OTM WEB APP
### Backend API Requirements
*Frontend & Backend Integration Reference*

<sub>ENDPOINT SPECIFICATION &nbsp;·&nbsp; DATA CONTRACTS &nbsp;·&nbsp; IMPLEMENTATION NOTES</sub>

</div>

<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:18px 0;">

<div style="background:#FCEEF3;border:1px solid #F3D5E0;border-radius:12px;padding:16px;color:#442536;">

### <span style="color:#B64B79">01</span> &nbsp; Scholarship (MEAP)

Applicant management, examination processing, scholar records, and payout claims.

**Endpoints**
- `/applicant-batches`
- `/applicants`
- `/exams`
- `/exam-batches`
- `/exam-attendees`
- `/scholars`
- `/payouts`
- `/payout-batches`
- `/payout-claims`

</div>

<div style="background:#EAF2FF;border:1px solid #D5E2F8;border-radius:12px;padding:16px;color:#243650;">

### <span style="color:#4777C5">02</span> &nbsp; Travel / Purchase Order

Travel ticket records, frontend-generated reference numbers, drivers, and vehicles.

**Endpoints**
- `/travel-tickets`
- `/drivers`
- `/vehicles`

**Key rule:** `ttNo` and `poNo` must be unique. Duplicate values must be rejected.

</div>

<div style="background:#EAF7F0;border:1px solid #D3EBDD;border-radius:12px;padding:16px;color:#244333;">

### <span style="color:#38845B">03</span> &nbsp; Scheduling

Task management, assigned people, events, reminder preferences, and notification history.

**Endpoints**
- `/tasks`
- `/people`
- `/events`
- `/settings/reminders`
- `/notification-log`

**Key rule:** Reminder settings must be a single record, with `GET` and `PUT`.

</div>

<div style="background:#F2EEFF;border:1px solid #E1D9F7;border-radius:12px;padding:16px;color:#382D52;">

### <span style="color:#8062BC">04</span> &nbsp; File Management

Upload and retrieve applicant documents and payout requirement files.

**Endpoints**
- `POST /files`
- `GET /files/:id`

**Key rule:** Uploads use multipart form data and return a file name and an openable link.

</div>
</div>

---

<div style="background:#F4F6F8;border-left:4px solid #718096;border-radius:6px;padding:12px 16px;margin:16px 0;">

**DOCUMENT PURPOSE**

This document defines the backend endpoints and data fields required by the OTM Web App frontend. It serves as a handoff reference for backend implementation and frontend API integration.

</div>

## 01 &nbsp; Scholarship (MEAP)

<div style="background:#FCEEF3;border-radius:10px;padding:12px 16px;margin:12px 0;">

### 1.1 &nbsp; Application batches
`/applicant-batches`

| Field | Description |
|---|---|
| `id` | Unique record identifier |
| `name` | Batch name |
| `createdAt` | Date/time created |

### 1.2 &nbsp; Applicants
`/applicants`

| Field | Description |
|---|---|
| `id` | Unique record identifier |
| `batchId` | Related application batch ID |
| `name` | Applicant name |
| `school` | School |
| `course` | Course |
| `barangay` | Barangay |
| `dateApplied` | Application date |
| `contactNumber` | Contact number |
| `email` | Email address |
| `status` | `Pending Review` / `Eligible for Examination` / `Rejected` |
| `notes` | Applicant notes |
| `documents.reportOfGrade` | File name or empty |
| `documents.grade12Id` | File name or empty |
| `documents.goodMoral` | File name or empty |
| `documents.indigency` | File name or empty |
| `examResult` | `Passed` / `Failed` or empty |
| `scholarId` | Related scholar ID or empty |

### 1.3 &nbsp; Exam schedules
`/exams`

| Field | Description |
|---|---|
| `id` | Unique record identifier |
| `examName` | Examination name |
| `dateScheduled` | Scheduled date |
| `venue` | Examination venue |
| `passingScore` | Required passing score |

### 1.4 &nbsp; Exam batches
`/exam-batches`

| Field | Description |
|---|---|
| `id` | Unique record identifier |
| `examId` | Related exam ID |
| `batchName` | Exam batch name |
| `dateScheduled` | Scheduled date |
| `timeOfExam` | Examination time |
| `venue` | Examination venue |

### 1.5 &nbsp; Exam attendees
`/exam-attendees`

| Field | Description |
|---|---|
| `id` | Unique record identifier |
| `batchId` | Related exam batch ID |
| `applicantId` | Related applicant ID |
| `status` | `Present` / `Absent` / `Pending` |
| `score` | Examination score |

### 1.6 &nbsp; Scholars
`/scholars`

| Field | Description |
|---|---|
| `id` | Unique record identifier |
| `applicantId` | Related applicant ID |
| `batchId` | Related application batch ID |
| `examName` | Examination name |
| `name` | Scholar name |
| `school` | School |
| `course` | Course |
| `yearLevel` | Current year level |
| `barangay` | Barangay |
| `dateStarted` | Scholarship start date |
| `email` | Email address |
| `contactNumber` | Contact number |
| `examScore` | Examination score |
| `disqualification` | `{ reason, date }` or empty |

### 1.7 &nbsp; Payout schedules
`/payouts`

| Field | Description |
|---|---|
| `id` | Unique record identifier |
| `payoutName` | Payout name |
| `dateStarted` | Payout start date |
| `venue` | Payout venue |

### 1.8 &nbsp; Payout batches
`/payout-batches`

| Field | Description |
|---|---|
| `id` | Unique record identifier |
| `payoutId` | Related payout schedule ID |
| `batchName` | Payout batch name |
| `dateScheduled` | Scheduled date |
| `timeOfPayout` | Payout time |
| `venue` | Payout venue |

### 1.9 &nbsp; Payout claims
`/payout-claims`

| Field | Description |
|---|---|
| `id` | Unique record identifier |
| `payoutBatchId` | Related payout batch ID |
| `scholarId` | Related scholar ID |
| `amount` | Payout amount |
| `reportOfGradeFile` | File name or link |
| `corFile` | File name or link |
| `claimStatus` | `Claimed` / `Not Claimed` / `On Hold` |

</div>

## 02 &nbsp; Travel Order / Purchase Order

<div style="background:#EAF2FF;border-radius:10px;padding:12px 16px;margin:12px 0;">

### 2.1 &nbsp; Travel tickets
`/travel-tickets`

| Field | Description |
|---|---|
| `id` | Unique record identifier |
| `ttNo` | Travel ticket number; generated by frontend |
| `poNo` | Purchase order number; generated by frontend |
| `driverId` | Related driver ID |
| `driverName` | Driver name |
| `vehicleId` | Related vehicle ID |
| `vehiclePlate` | Vehicle plate number |
| `vehicleType` | Vehicle type |
| `vehicleFuelType` | Vehicle fuel type |
| `destination` | Travel destination |
| `purpose` | Travel purpose |
| `date` | Travel date |
| `gasoline` | Gasoline information / amount |
| `printed` | Boolean (`true` / `false`) |

<div style="background:#FFF4E5;border:1px solid #F3D8AD;border-radius:8px;padding:12px;margin:12px 0;">

**IMPORTANT · Unique reference numbers**

- `ttNo` and `poNo` are generated by the frontend.
- Both values must be unique.
- The backend must reject duplicate `ttNo` or duplicate `poNo` values with an error response.
- The frontend will use the error response to try the next available number.

</div>

### 2.2 &nbsp; Drivers
`/drivers`

| Field | Description |
|---|---|
| `id` | Unique record identifier |
| `name` | Driver name |
| `licenseNo` | Driver's license number |

### 2.3 &nbsp; Vehicles
`/vehicles`

| Field | Description |
|---|---|
| `id` | Unique record identifier |
| `plateNo` | Vehicle plate number |
| `type` | Vehicle type |
| `makeModel` | Vehicle make and model |
| `fuelType` | Vehicle fuel type |

</div>

## 03 &nbsp; Scheduling

<div style="background:#EAF7F0;border-radius:10px;padding:12px 16px;margin:12px 0;">

### 3.1 &nbsp; Tasks
`/tasks`

| Field | Description |
|---|---|
| `id` | Unique record identifier |
| `title` | Task title |
| `notes` | Task notes |
| `dateIso` | Task date in ISO format |
| `time` | Task time |
| `assignedToId` | Related person ID |
| `priority` | `low` / `medium` / `high` |
| `done` | Boolean (`true` / `false`) |

### 3.2 &nbsp; People
`/people`

| Field | Description |
|---|---|
| `id` | Unique record identifier |
| `name` | Person's name |
| `email` | Email address |
| `phone` | Phone number |
| `emailNotifications` | Boolean (`true` / `false`) |
| `phoneNotifications` | Boolean (`true` / `false`) |

### 3.3 &nbsp; Events
`/events`

| Field | Description |
|---|---|
| `id` | Unique record identifier |
| `headerTitle` | Event title |
| `description` | Event description |
| `date` | Event date in ISO format (`yyyy-mm-dd`) |
| `color` | Optional dashboard color tag: `teal`, `blue`, `purple`, `amber`, `rose` or `slate` (the app can ignore it) |

Created, edited and deleted from the Scheduling > Events page (`GET`, `POST`, `PUT`, `DELETE`, plus `GET /events/:id`). The app reads the same records for the calendar (grouped by date), the event happening now (today's date), the events coming up next (dates after today) and the event details.

### 3.4 &nbsp; Reminder settings
`/settings/reminders`

**Single-record resource — `GET` and `PUT` only**

| Field | Description |
|---|---|
| `defaultLeadTime` | Default reminder lead-time value |
| `leadTimeUnit` | `minutes before` / `hours before` / `days before` |
| `defaultPriority` | Default task priority |

### 3.5 &nbsp; Notification log
`/notification-log`

| Field | Description |
|---|---|
| `id` | Unique record identifier |
| `taskId` | Related task ID |
| `title` | Notification title |
| `person` | Recipient/person |
| `datetime` | Notification date and time |
| `event` | `created` / `updated` / `rescheduled` / `cancelled` / `reminder` / `test` |
| `smsSent` | SMS delivery status |
| `emailSent` | Email delivery status |
| `reminderLabel` | Reminder label |

</div>

## 04 &nbsp; File Management

<div style="background:#F2EEFF;border-radius:10px;padding:12px 16px;margin:12px 0;">

Applicant documents and payout requirement files are stored as file names or links in their respective records. Actual file upload and retrieval are handled through these endpoints.

### 4.1 &nbsp; Upload a file
`POST /files`

| Request / Response | Description |
|---|---|
| Request | Send the file using `multipart/form-data` |
| Response | Return the uploaded file name |
| Response | Return a link that can be used to open the file |

### 4.2 &nbsp; Open a file
`GET /files/:id`

| Request / Response | Description |
|---|---|
| Request | Provide the file ID in the URL |
| Response | Return the file |

</div>

---

## Backend implementation checklist

<div style="background:#F4F6F8;border:1px solid #E1E5EA;border-radius:10px;padding:14px 16px;">

- [ ] Preserve the exact field names and enumerated values in this specification.
- [ ] Enforce uniqueness for both `ttNo` and `poNo`, including concurrent requests.
- [ ] Implement `/settings/reminders` with `GET` and `PUT`, maintaining one settings record.
- [ ] Accept multipart form data for file uploads.
- [ ] Return the uploaded file name and an accessible file link.
- [ ] Return the requested file when `GET /files/:id` is called.

</div>

<div align="center">

<sub>OTM WEB APP &nbsp;·&nbsp; BACKEND ENDPOINT REQUIREMENTS &nbsp;·&nbsp; FRONTEND / BACKEND HANDOFF</sub>

</div>
