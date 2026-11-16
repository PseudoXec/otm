# OTM Web App: Backend Endpoints Needed

Simple list of what the front end needs. **The backend only stores and returns data.**
Everything computed (cards, charts, counts, percentages, statuses, ticket and purchase numbers, timelines) is done in the front end, so none of that is listed here.

- Base path: `/api/v1`
- Every request needs `Authorization: Bearer <token>` from the existing auth
- Dates as `2026-11-20`, times as `14:30`
- No admin or staff roles. Every account is a normal user.
- Accounts and login are not listed here (handled by the existing auth).
- Every resource below only needs the standard calls. Just store the fields and return them; the front end handles the rest (filtering, joining, counting):
  - `GET /resource` returns the list
  - `GET /resource/:id` returns one
  - `POST /resource` creates one (returns the saved record with its `id`)
  - `PUT /resource/:id` updates one
  - `DELETE /resource/:id` deletes one
- Exceptions (not the standard calls): the reminder settings (one record: `GET` and `PUT` only) and section 4 (files).

---

## 1. Scholarship (MEAP)

### Application batches (`/applicant-batches`)
- id
- name
- createdAt

### Applicants (`/applicants`)
- id
- batchId
- name
- school
- course
- barangay
- dateApplied
- contactNumber
- email
- status (`Pending Review` / `Eligible for Examination` / `Rejected`)
- notes
- documents (each a file name or empty):
  - reportOfGrade
  - grade12Id
  - goodMoral
  - indigency
- examResult (`Passed` / `Failed` or empty)
- scholarId (or empty)

### Exam schedules (`/exams`)
- id
- examName
- dateScheduled
- venue
- passingScore

### Exam batches (`/exam-batches`)
- id
- examId
- batchName
- dateScheduled
- timeOfExam
- venue

### Exam attendees (`/exam-attendees`)
- id
- batchId
- applicantId
- status (`Present` / `Absent` / `Pending`)
- score

### Scholars (`/scholars`)
- id
- applicantId
- batchId
- examName
- name
- school
- course
- yearLevel
- barangay
- dateStarted
- email
- contactNumber
- examScore
- disqualification (`{ reason, date }` or empty)

### Payout schedules (`/payouts`)
- id
- payoutName
- dateStarted
- venue

### Payout batches (`/payout-batches`)
- id
- payoutId
- batchName
- dateScheduled
- timeOfPayout
- venue

### Payout claims (`/payout-claims`)
- id
- payoutBatchId
- scholarId
- amount
- reportOfGradeFile
- corFile
- claimStatus (`Claimed` / `Not Claimed` / `On Hold`)

---

## 2. Travel Order / Purchase Order

### Travel tickets (`/travel-tickets`)
- id
- ttNo
- poNo
- driverId
- driverName
- vehicleId
- vehiclePlate
- vehicleType
- vehicleFuelType
- destination
- purpose
- date
- gasoline
- printed (true/false)
- Note:
  - `ttNo` and `poNo` are made by the front end
  - Please make both **unique**, and reject a duplicate with an error so the screen can try the next number

### Drivers (`/drivers`)
- id
- name
- licenseNo

### Vehicles (`/vehicles`)
- id
- plateNo
- type
- makeModel
- fuelType

---

## 3. Scheduling

### Tasks (`/tasks`)
- id
- title
- notes
- dateIso
- time
- assignedToId
- priority (`low` / `medium` / `high`)
- done (true/false)

### People (`/people`)
- id
- name
- email
- phone
- emailNotifications (true/false)
- phoneNotifications (true/false)

### Events (`/events`)
- id
- headerTitle
- description
- date (`yyyy-mm-dd`)
- color (optional dashboard color tag: `teal`, `blue`, `purple`, `amber`, `rose` or `slate`; the app can ignore it)
- Created, edited and deleted from the Scheduling > Events page: `GET /events`, `GET /events/:id`, `POST /events`, `PUT /events/:id`, `DELETE /events/:id`
- The app reads the same records: the calendar (all events grouped by date), the event happening now (today's date), the events coming up next (dates after today), and the event details (`headerTitle`, `description`, `date`)

### Reminder settings (`/settings/reminders`)
- One record only: `GET` and `PUT`
- defaultLeadTime
- leadTimeUnit (`minutes before` / `hours before` / `days before`)
- defaultPriority

### Notification log (`/notification-log`)
- id
- taskId
- title
- person
- datetime
- event (`created` / `updated` / `rescheduled` / `cancelled` / `reminder` / `test`)
- smsSent
- emailSent
- reminderLabel

---

## 4. Files

Applicant documents and payout requirement files. The records above only store the file name or link.

### Upload a file
- `POST /files`
- Send:
  - the file (multipart)
- Get back:
  - file name
  - a link to open it

### Open a file
- `GET /files/:id`
- Get back:
  - the file
