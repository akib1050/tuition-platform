# Project Initiation Document --- Multi-Tenant Tuition Management Platform

**Working title:** TuitionHub (placeholder)\
**Document type:** Project initiation / product requirements baseline\
**Status:** Initial draft --- validate decisions during discovery\
**Primary owner:** Project owner / platform administrator\
**Initial target market:** Private tutors, coaching centres, and
independent teachers\
**Initial deployment model:** Multi-tenant SaaS web application

------------------------------------------------------------------------

## 1. Project Overview

The goal is to build a secure, reusable tuition-management platform that
can be sold to multiple teachers or coaching providers. Each buyer
should be able to register, create and brand their own tuition portal,
invite or register students, manage classes, track attendance, conduct
online examinations, publish marks, and notify students.

The platform must support many independent tuition portals from one
application. Each portal's users and academic data must remain isolated
from every other portal. The product should be configurable so that
different teachers can use the same underlying platform while choosing
their own portal name, branding, academic structure, and settings.

This is not intended to be a single teacher's private attendance
application. It is a **multi-tenant SaaS product**.

## 2. Product Vision and Objectives

### Vision

Provide teachers and coaching providers with an affordable, easy-to-use
online portal for managing their students, attendance, examinations,
results, and communication.

### Primary objectives

1.  Allow a teacher or tuition provider to sign up using Google
    authentication.
2.  Let each buyer create and configure a separate tuition portal during
    onboarding.
3.  Give teachers tools to manage students, classes, attendance, exams,
    marks, and results.
4.  Give students secure personal accounts to view their profiles,
    attendance, exams, marks, and notifications.
5.  Support online examinations with defined start/end times and answer
    submission.
6.  Publish exam results and notify the relevant students.
7.  Ensure tenant data isolation, secure authentication, authorization,
    and reliable backups.
8.  Build a maintainable platform that can scale as more teachers and
    students subscribe.

### Success indicators

-   A new teacher can create a portal and complete initial setup without
    developer assistance.
-   A teacher can add students, record attendance, create an exam, mark
    submissions, and publish results.
-   A student can sign in and see only the information belonging to
    their tuition portal.
-   No tenant can access another tenant's data through the UI or API.
-   The platform can add new tenants without creating a separate
    application deployment for each one.

## 3. Users, Roles, and Permissions

The system should use role-based access control (RBAC), with tenant
membership included in authorization checks.

### 3.1 Platform Administrator

The platform administrator operates the SaaS product itself.

Responsibilities may include: - View and manage tenant accounts. -
Suspend or reactivate a tenant when necessary. - Monitor platform usage
and system health. - Manage platform-wide configuration. - Review
subscription and billing status when billing is introduced. - Access
audit and security events.

Platform administration must be separate from ordinary teacher accounts.
Platform administrators should not automatically receive unrestricted
access to tenant academic records.

### 3.2 Tenant Owner / Teacher

A tenant owner is the buyer who creates a tuition portal. A tenant may
later support additional teachers or staff.

Responsibilities: - Set the tuition portal name and basic details. -
Configure branding and portal settings. - Create classes, batches,
subjects, and academic sessions. - Add, invite, or import students. -
Create teacher/staff accounts and assign permissions if multi-teacher
support is enabled. - Record and review attendance. - Create exams and
questions. - Review student submissions and assign marks. - Publish
results. - View student attendance and performance reports.

### 3.3 Student

A student belongs to a tuition portal and may be assigned to one or more
classes/batches within that tenant.

Capabilities: - Sign in securely. - View and update permitted profile
information. - View class and attendance history. - View attendance
summaries and graphs. - See available and upcoming exams. - Submit
answers within the allowed exam period. - View published results and
marks. - Receive notifications about exams, results, and relevant
updates.

### 3.4 Future roles

Potential future roles include: - Parent/guardian: view a linked
student's attendance, notices, and results. - Teaching assistant:
limited attendance and exam-management permissions. - Accountant:
payment and fee-management permissions. - Tenant manager: manage a
portal without full ownership privileges.

These roles are not required for the first release unless discovery
identifies a strong need.

## 4. Tenant Onboarding and Portal Creation

This is a core product differentiator and must be considered in the
initial architecture.

### Proposed onboarding flow

1.  Visitor selects **Sign up with Google**.
2.  Google OAuth authenticates the user.
3.  The application checks whether the Google identity already belongs
    to an account.
4.  A new user is guided through tenant creation.
5.  The user enters the required portal information, such as:
    -   Tuition portal / institute name.
    -   Preferred portal URL or subdomain, subject to availability.
    -   Owner/teacher display name.
    -   Contact email and phone (optional or required based on product
        policy).
    -   Country, time zone, and preferred language.
    -   Logo and brand colour (can be completed later).
    -   Short description and address (optional).
6.  The user reviews and accepts the platform terms and privacy policy.
7.  The system creates the tenant, owner membership, and default
    settings in one transaction.
8.  The owner lands on the new portal's setup dashboard.

### Tenant URL strategy

Consider one of these approaches:

-   **Subdomain:** `portal-slug.example.com` --- recommended SaaS
    experience, but requires wildcard DNS and SSL configuration.
-   **Path-based:** `example.com/portal/portal-slug` --- simpler initial
    infrastructure.
-   **Custom domain:** `www.teacher-domain.com` --- future premium
    feature requiring domain verification and TLS setup.

The chosen tenant identifier must be unique, validated, and immutable or
carefully changeable. Do not use a tenant's display name as the only
security boundary.

### Google authentication and account ownership

-   Use Google OAuth / OpenID Connect through a maintained
    authentication solution.
-   The initial platform owner account is expected to use
    **alihaiderakib@gmail.com**.
-   The GitHub account and repository ownership should also use the
    user's personal GitHub identity associated with
    **alihaiderakib@gmail.com**.
-   These email addresses are project ownership preferences, not
    credentials. Never store passwords, OAuth secrets, access tokens, or
    private keys in source control.
-   Configure OAuth client IDs and secrets through environment variables
    and the deployment provider's secret manager.
-   Verify email identity from the provider's trusted claims; do not
    trust a user-submitted email field for authentication.
-   Decide whether students must also use Google login or can use
    tenant-issued credentials/invitations. The recommended initial
    design is to support Google sign-in where practical, while allowing
    teacher-managed student invitations and secure account activation
    for students who do not have Google accounts.

## 5. Functional Requirements

### 5.1 Authentication and Account Management

-   Google sign-in for teacher/tenant-owner onboarding.
-   Secure login and logout.
-   Session expiry and revocation.
-   Account linking and duplicate-account handling.
-   Student account invitation/activation.
-   Passwordless or secure credential-based fallback for students, if
    Google is not mandatory.
-   Profile management.
-   Account deactivation and data-retention handling.
-   Role- and tenant-aware authorization on every protected server
    operation.

### 5.2 Tenant and Portal Management

-   Create a tenant during onboarding.
-   Configure portal name, logo, branding, contact information, time
    zone, and academic defaults.
-   Generate a unique portal slug/subdomain.
-   Tenant settings page.
-   Invite additional teachers in a later phase.
-   Tenant status and subscription status fields for future SaaS
    billing.
-   Tenant data export and deletion workflows, subject to
    retention/legal requirements.

### 5.3 Student Management

Teacher capabilities: - Create, edit, view, archive, and deactivate
student records. - Assign a student to a class, batch, or subject. -
Store student name, student ID, contact details, guardian details
(optional), joining date, and status. - Import students from CSV in a
later iteration. - View an individual student's attendance and exam
history.

Student capabilities: - View their own profile. - View their enrolled
classes/batches. - View their own attendance, exams, results, and
notifications. - Edit only fields permitted by the tenant's settings.

### 5.4 Teacher and Class Management

-   Maintain teacher profiles within a tenant.
-   Create classes, batches, subjects, and academic sessions.
-   Assign teachers to classes or subjects.
-   Enrol students in classes/batches.
-   Define active/inactive status and effective dates.
-   Support a single-teacher tenant initially, without preventing
    multiple teachers later.

### 5.5 Attendance Management

Teacher capabilities: - Select a class/batch and date. - Mark students
present, absent, late, or excused. - Edit attendance subject to
permissions and audit history. - View attendance by date, student,
class, and period. - View an individual student's attendance list. -
View attendance graphs, such as daily/weekly/monthly trends and
attendance percentage. - Filter and export attendance records in a later
iteration.

Student capabilities: - View their attendance calendar/list. - View
attendance percentage and summary graphs. - See the status and date of
each attendance record.

Important rules: - Prevent duplicate attendance records for the same
student, class/session, and attendance date unless multiple sessions per
day are explicitly supported. - Record who created or changed an
attendance entry and when. - Define how holidays, cancelled classes,
excused absences, and late arrivals affect percentages. - Use the
tenant's configured time zone for date boundaries.

### 5.6 Online Examination and Question Management

Teacher capabilities: - Create an exam with title, instructions,
class/batch, subject, total marks, pass marks, start time, end time, and
duration. - Add questions and assign marks to each question. - Support
question types in stages: - Multiple choice (single correct answer). -
Multiple select. - True/false. - Short answer. - Long/descriptive
answer. - Save an exam as draft, schedule it, publish it, close it, or
cancel it. - Preview the student exam experience. - Review submissions
and assign marks. - Add feedback or remarks. - Publish results when
marking is complete.

Student capabilities: - View scheduled and available exams. - Read exam
instructions and rules. - Start an exam only when eligible and within
the allowed time. - Answer questions and submit before the deadline. -
See submission confirmation and status. - View marks and feedback only
after results are published.

Exam rules and safeguards: - Enforce start/end time and duration on the
server, not only in the browser. - Define late-submission policy
explicitly. - Autosave answers where feasible. - Prevent unauthorized
access to draft questions and unpublished answer keys. - Store
submission timestamps and status. - Handle network interruptions and
duplicate submission attempts safely. - Clearly communicate that
browser-based exams cannot guarantee prevention of cheating. Advanced
proctoring is outside the initial scope.

### 5.7 Marking and Result Portal

-   Teachers can mark objective questions automatically where an answer
    key exists.
-   Teachers can manually mark descriptive answers.
-   Calculate obtained marks, total marks, percentage, and pass/fail
    status.
-   Support teacher feedback and remarks.
-   Keep results in draft until the teacher publishes them.
-   Publish results for an entire exam or selected eligible students,
    depending on policy.
-   Notify students when their results are published.
-   Students can view a result portal containing exam name, date, marks,
    total marks, percentage, status, and teacher feedback.
-   Corrected marks after publication should create an audit record and
    trigger an updated-result notification.
-   Students must never see another student's result.

### 5.8 Notifications

Initial notification channels: - In-app notification centre. - Email
notifications for important events, if an email provider is configured.

Events: - Student invitation/account activation. - New or rescheduled
exam. - Upcoming exam reminder (optional). - Exam submission
confirmation. - Result published. - Published result updated. -
Important teacher announcement (future enhancement).

Notifications should be tenant-scoped and user-specific. Add read/unread
status and timestamps. Avoid exposing marks or private student
information in email subject lines or notification previews unless
explicitly approved by product policy.

### 5.9 Dashboard and Reporting

Teacher dashboard: - Total active students. - Class/batch overview. -
Attendance summary. - Students with low attendance. - Upcoming exams. -
Recent submissions and marking status. - Recently published results.

Student dashboard: - Attendance summary and graph. - Upcoming exams. -
Recent results. - Unread notifications. - Enrolled classes/batches.

## 6. Proposed Technology Stack

### Application architecture

The requirement says the backend should be Next.js and the frontend
should be React. Since **Next.js is a React framework**, the recommended
interpretation is one Next.js application using React for the UI, with
server-side backend capabilities.

Recommended initial architecture: - **Full-stack web framework:**
Next.js with App Router and TypeScript. - **Frontend UI:** React
components within Next.js; responsive design for desktop, tablet, and
mobile. - **Backend:** Next.js Route Handlers / Server Actions for
application APIs and server-side operations. - **Database:**
PostgreSQL. - **ORM and migrations:** Prisma ORM or Drizzle ORM; choose
one during technical discovery. - **Authentication:** Auth.js or another
maintained OIDC-compatible solution with Google provider. -
**Validation:** Zod or an equivalent schema validation library. -
**Charts:** A React charting library such as Recharts. - **UI styling:**
Tailwind CSS with an accessible component system. - **Testing:** Unit,
integration, and end-to-end tests (for example, Vitest and
Playwright). - **Package manager:** Choose npm, pnpm, or yarn and
standardize it in the repository.

A separate React SPA and separate API server are not necessary for the
first version. If the product later needs mobile apps, public APIs,
background processing, or independent scaling, backend services can be
extracted without changing the product's tenant model.

### Database environments

**Local development** - PostgreSQL running locally or through Docker
Compose. - Local database migrations and seed data. - `.env.local` for
local configuration, excluded from Git.

**Production** - Managed PostgreSQL from a reputable cloud provider. -
Candidate options include Neon, Supabase PostgreSQL, or a managed
PostgreSQL service from the chosen cloud provider. - Select based on
region availability, backup/restore, connection pooling, monitoring,
access controls, data residency, and total cost. - Use separate
development, staging, and production databases. - Never use production
student data in local development unless properly anonymized and
explicitly authorized.

PostgreSQL should remain the database engine in both local and
production environments to reduce compatibility surprises.

### Hosting and supporting services

Potential deployment choices: - Next.js hosting on Vercel or a container
platform. - Managed PostgreSQL with automated backups and point-in-time
recovery where available. - Object storage for logos, profile pictures,
and future attachments. - Transactional email provider for invitations
and result notifications. - Centralized application logging and error
monitoring. - A background job/queue service if scheduled reminders and
notification volume outgrow simple scheduled tasks.

Provider selection is an implementation decision and should be confirmed
after reviewing pricing, regional availability, data protection, and
operational requirements.

## 7. Multi-Tenant Architecture and Data Isolation

This is a foundational requirement. The application must be designed as
multi-tenant from the first database migration.

### Recommended initial model

Use a **shared PostgreSQL database with shared tables and a `tenant_id`
column** on tenant-owned records. This is generally cost-effective and
operationally straightforward for an early-stage SaaS product.

Core rules: 1. Every tenant-owned record must be associated with a
tenant. 2. Every query and mutation must be scoped to the authenticated
user's tenant membership. 3. Never accept a tenant ID from the browser
as proof of authorization. 4. Resolve tenant context from a trusted
authenticated session and validated portal routing. 5. Enforce tenant
ownership in service/data-access functions, not only in UI components.
6. Add database foreign keys and unique constraints that include
`tenant_id` where appropriate. 7. Consider PostgreSQL Row-Level Security
(RLS) as an additional defence-in-depth layer after careful
implementation and testing. 8. Add automated tests that attempt
cross-tenant reads and writes.

### Important data relationships

-   A user can have one or more tenant memberships.
-   A tenant has one or more teachers and students.
-   A tenant owns its classes, batches, subjects, attendance, exams,
    questions, submissions, results, and notifications.
-   A student can be enrolled in multiple classes/batches within a
    tenant.
-   A teacher can teach multiple classes/subjects within a tenant.
-   A student or teacher may eventually belong to more than one tenant,
    but access must always be through an explicit membership.

Avoid designing the `users` table as if one email address can only ever
belong to one tuition portal. Separate global identity from tenant
membership.

## 8. Initial Data Model (Conceptual)

The following is a starting point, not a final migration specification.

  -----------------------------------------------------------------------
  Entity                  Purpose                 Important fields /
                                                  relationships
  ----------------------- ----------------------- -----------------------
  User                    Global login identity   id, name, email,
                                                  avatar, provider
                                                  identity

  Tenant                  A buyer's tuition       id, name, slug, status,
                          portal                  time zone, branding

  Membership              Connects a user to a    user_id, tenant_id,
                          tenant                  role, status

  StudentProfile          Student-specific        tenant_id, user_id,
                          details                 student_code,
                                                  guardian/contact fields

  TeacherProfile          Teacher-specific        tenant_id, user_id,
                          details                 display_name, status

  Class                   Class/batch definition  tenant_id, name,
                                                  academic_session

  Subject                 Subject definition      tenant_id, name

  ClassTeacher            Teacher/class/subject   tenant_id, class_id,
                          assignment              teacher_id, subject_id

  Enrollment              Student/class           tenant_id, student_id,
                          relationship            class_id, status, dates

  AttendanceSession       A class meeting or      tenant_id, class_id,
                          attendance event        date, session metadata

  AttendanceRecord        A student's attendance  tenant_id, session_id,
                          status                  student_id, status,
                                                  marked_by

  Exam                    Exam metadata and       tenant_id, class_id,
                          schedule                title, start/end,
                                                  duration, status

  Question                Exam question           tenant_id, exam_id,
                                                  type, content, marks,
                                                  order

  QuestionOption          Options for objective   tenant_id, question_id,
                          questions               option text,
                                                  correctness

  ExamSubmission          A student's exam        tenant_id, exam_id,
                          attempt                 student_id, started_at,
                                                  submitted_at, status

  Answer                  A student's response    tenant_id,
                                                  submission_id,
                                                  question_id, answer
                                                  content

  Result                  Marking and publication tenant_id,
                          record                  submission_id,
                                                  obtained_marks, status,
                                                  published_at

  Notification            User-facing event       tenant_id, user_id,
                                                  type, content, read_at

  AuditLog                Important activity      tenant_id,
                          history                 actor_user_id, action,
                                                  entity, timestamp
  -----------------------------------------------------------------------

Use database constraints to prevent duplicate enrolments, duplicate
attendance entries, and duplicate exam submissions where applicable.
Store timestamps consistently (typically UTC) and render them in the
tenant's configured time zone.

## 9. Security, Privacy, and Reliability Requirements

Security is a release requirement, not a later enhancement.

### Authentication and authorization

-   Use a maintained authentication library and Google's supported
    OAuth/OIDC flow.
-   Validate OAuth state, nonce, issuer, audience, and callback
    configuration through the chosen library.
-   Secure cookies with `HttpOnly`, `Secure` in production, and
    appropriate `SameSite` settings.
-   Implement server-side RBAC and tenant membership checks on every
    protected operation.
-   Apply least privilege to platform administrators, tenant owners,
    teachers, and students.
-   Provide account deactivation and session revocation.

### Application and API security

-   Validate all input on the server.
-   Use ORM parameterization; never concatenate untrusted SQL.
-   Protect state-changing requests against CSRF where applicable.
-   Apply rate limits to login, invitations, exam submission, and other
    abuse-prone endpoints.
-   Set secure HTTP headers and a suitable Content Security Policy.
-   Restrict file uploads by type, size, and authorization; scan files
    if uploads are introduced.
-   Avoid exposing secrets, stack traces, private question keys, or
    other tenants' information in API responses.
-   Keep dependencies patched and run vulnerability checks.

### Data protection

-   Encrypt data in transit using HTTPS.
-   Use managed database encryption at rest where available.
-   Store secrets in environment variables locally and a secret manager
    in hosted environments.
-   Back up production data and periodically test restoration.
-   Define retention, export, and deletion policies.
-   Collect only student data needed for the service.
-   Establish an appropriate privacy notice and terms before public
    launch.
-   Consider applicable child/student privacy and data-protection
    obligations in every target market.

### Auditability

Log important actions, including: - Tenant creation and settings
changes. - Student/teacher creation and deactivation. - Attendance
creation and edits. - Exam creation, schedule changes, and
publication. - Mark changes and result publication. - Role and
permission changes.

Audit logs should be append-oriented and protected from ordinary tenant
users editing or deleting them.

## 10. Non-Functional Requirements

-   **Usability:** Simple workflows for teachers who may not be
    technically experienced.
-   **Responsive design:** Support common desktop and mobile browser
    sizes.
-   **Performance:** Paginate large student, attendance, and result
    lists; index common filters.
-   **Availability:** Choose hosting and database services with
    reliability appropriate to the launch stage.
-   **Scalability:** Support additional tenants and growing student
    counts without tenant-specific deployments.
-   **Maintainability:** TypeScript, modular domain boundaries,
    consistent naming, migrations, and automated tests.
-   **Accessibility:** Keyboard navigation, readable contrast, labels,
    and accessible form errors.
-   **Observability:** Structured logs, error monitoring, health checks,
    and database monitoring.
-   **Recoverability:** Automated backups and documented restore
    procedures.

Set measurable service-level targets after expected tenant and student
volumes are known.

## 11. Suggested Application Modules

A modular monolith is recommended initially. Keep domain modules
separated in code while deploying one application.

Suggested modules: 1. Authentication and identity. 2. Tenant onboarding
and portal configuration. 3. User, teacher, and student management. 4.
Classes, batches, subjects, and enrolments. 5. Attendance. 6.
Examination and question bank. 7. Submission and answer evaluation. 8.
Marks and result publication. 9. Notifications. 10. Dashboards and
reports. 11. Platform administration. 12. Subscription and billing
(future).

Suggested high-level project structure:

``` text
tuition-platform/
├── prisma/                    # Or drizzle/ — schema and migrations
├── public/
├── src/
│   ├── app/
│   │   ├── (public)/
│   │   ├── (auth)/
│   │   ├── (tenant)/
│   │   ├── (platform-admin)/
│   │   └── api/
│   ├── components/
│   ├── features/
│   │   ├── tenants/
│   │   ├── students/
│   │   ├── teachers/
│   │   ├── classes/
│   │   ├── attendance/
│   │   ├── exams/
│   │   ├── results/
│   │   └── notifications/
│   ├── lib/
│   │   ├── auth/
│   │   ├── db/
│   │   ├── security/
│   │   └── validation/
│   ├── server/
│   │   ├── services/
│   │   └── repositories/
│   └── types/
├── tests/
├── .env.example
├── docker-compose.yml
└── README.md
```

The exact structure may change after selecting the ORM and
authentication library. Keep database access and authorization logic out
of presentation components.

## 12. MVP Scope and Delivery Phases

### Phase 0 --- Discovery and foundation

-   Confirm product name and target buyer.
-   Finalize single-teacher vs multi-teacher tenant assumptions.
-   Choose Next.js version, ORM, authentication approach, and hosting
    direction.
-   Define tenant URL strategy.
-   Define student account activation approach.
-   Create repository under the personal GitHub account associated with
    `alihaiderakib@gmail.com`.
-   Establish coding standards, branch strategy, CI checks, environment
    configuration, and database migrations.
-   Create initial architecture decision records.

### Phase 1 --- Secure SaaS foundation

-   Next.js application scaffold with TypeScript.
-   Local PostgreSQL using Docker Compose.
-   Database schema and migrations.
-   Google login for tenant owners.
-   User, tenant, and membership model.
-   Tenant onboarding wizard and unique portal slug.
-   Tenant-aware routing and authorization.
-   Basic platform-admin controls.
-   Automated authentication and cross-tenant isolation tests.

**Exit criteria:** A teacher can sign in with Google, create a tuition
portal, and access only that portal's protected dashboard.

### Phase 2 --- Student and class management

-   Student CRUD and invitation/activation.
-   Teacher profile.
-   Class, batch, and subject management.
-   Student enrolment.
-   Student and teacher dashboards.
-   Profile pages.

**Exit criteria:** A teacher can create classes and manage enrolled
students; a student can sign in and see their own profile and classes.

### Phase 3 --- Attendance

-   Attendance session creation.
-   Present/absent/late/excused marking.
-   Attendance list and filters.
-   Student attendance history.
-   Attendance percentage and graph.
-   Attendance edit audit trail.

**Exit criteria:** Teachers can record and review attendance, and
students can see only their own attendance.

### Phase 4 --- Online examinations

-   Exam creation and scheduling.
-   Question and option management.
-   Student exam interface.
-   Server-side time enforcement.
-   Autosave and submission handling.
-   Submission review.

**Exit criteria:** A teacher can schedule an exam and students can
submit answers within the configured rules.

### Phase 5 --- Marking, results, and notifications

-   Automatic marking for supported objective questions.
-   Manual marking for descriptive answers.
-   Result draft and publication workflow.
-   Student result portal.
-   In-app result notification.
-   Email notification integration.
-   Updated-result audit and notification.

**Exit criteria:** Teachers can publish results and students receive a
notification and can view their own published results.

### Phase 6 --- SaaS readiness and launch

-   Tenant branding improvements.
-   Production hosting and managed PostgreSQL.
-   Monitoring, backups, and restore test.
-   Terms, privacy policy, and support contact.
-   Usage analytics and tenant administration.
-   Load, security, and end-to-end testing.
-   Subscription plans and payment integration, if required for the
    first commercial release.

## 13. Initial User Stories

### Tenant owner

-   As a teacher, I want to sign up with Google so that I can create my
    tuition portal without creating another password.
-   As a teacher, I want to choose a portal name and URL so that my
    students can access my branded portal.
-   As a teacher, I want to add students and assign them to classes so
    that I can organize my tuition operation.
-   As a teacher, I want to record attendance and view graphs so that I
    can identify students with poor attendance.
-   As a teacher, I want to create timed exams so that students can take
    assessments online.
-   As a teacher, I want to mark submissions and publish results so that
    students can see their performance.
-   As a teacher, I want to receive a clear indication of pending
    marking so that results are not accidentally left unpublished.

### Student

-   As a student, I want to sign in securely so that I can access my
    personal tuition portal.
-   As a student, I want to view my attendance history and percentage so
    that I can track my participation.
-   As a student, I want to see upcoming exams and their time limits so
    that I can prepare.
-   As a student, I want to submit answers before the deadline so that
    my work is recorded.
-   As a student, I want to receive a notification when results are
    published so that I know when marks are available.
-   As a student, I want to view my marks and teacher feedback
    privately.

### Platform operator

-   As a platform administrator, I want to manage tenant status so that
    I can support and protect the SaaS platform.
-   As a platform administrator, I want to monitor platform health and
    usage without casually accessing private academic data.

## 14. Acceptance Criteria for Critical Workflows

### Google signup and tenant creation

-   Unauthenticated visitors can start Google sign-in.
-   A successful first-time owner sign-in leads to portal setup.
-   A duplicate tenant slug is rejected with a useful message.
-   Tenant and owner membership are created atomically.
-   A failed setup does not leave a partially created tenant.
-   The owner can access the newly created tenant dashboard.
-   A user cannot access a tenant without a valid membership.

### Attendance

-   Only authorized teachers for the relevant tenant/class can mark
    attendance.
-   A student sees only their own attendance.
-   Duplicate attendance for the same session/student is prevented.
-   Attendance edits record the actor and timestamp.
-   Summary percentages follow documented attendance rules.

### Examination and result

-   Only authorized teachers can create or publish exams.
-   Students cannot access an exam before its start time or after its
    allowed submission window, except under an explicit policy.
-   The server validates submission eligibility and timestamps.
-   A student cannot submit another student's attempt.
-   Unpublished marks are hidden from students.
-   Publishing a result creates a notification for the intended
    student(s).
-   A student cannot view another student's result by changing a URL or
    request identifier.

### Tenant isolation

-   All tenant-owned reads and writes are scoped to the authenticated
    tenant membership.
-   Automated tests verify that users from tenant A cannot read, modify,
    or infer tenant B's private records.
-   Background jobs and notification workers also preserve tenant
    boundaries.

## 15. Risks and Mitigations

  -----------------------------------------------------------------------
  Risk                    Impact                  Mitigation
  ----------------------- ----------------------- -----------------------
  Cross-tenant data       Critical privacy and    Tenant-aware data
  exposure                trust failure           access, authorization
                                                  tests, database
                                                  constraints, optional
                                                  RLS

  Incorrect exam deadline Student disputes and    Server-side time
  handling                lost submissions        checks, UTC storage,
                                                  explicit late policy,
                                                  autosave

  Account duplication or  Unauthorized access     Trusted Google
  account takeover                                identity, safe account
                                                  linking, secure
                                                  sessions

  Data loss               Business interruption   Automated backups,
                                                  point-in-time recovery
                                                  where available,
                                                  restore drills

  Email delivery failure  Missed                  In-app notification as
                          invitations/results     primary record, email
                                                  retries and delivery
                                                  monitoring

  Scope expansion         Delayed launch          MVP phases, explicit
                                                  out-of-scope list,
                                                  product-owner approval

  High cloud costs        Poor commercial         Usage monitoring,
                          viability               pagination, efficient
                                                  queries, cost review

  Student privacy         Legal and reputational  Data minimization,
  obligations             risk                    privacy policy,
                                                  retention controls,
                                                  legal review for target
                                                  markets
  -----------------------------------------------------------------------

## 16. Out of Scope for the Initial MVP

Unless explicitly promoted into the MVP: - Native Android/iOS
applications. - Live video classes. - Automated AI grading. -
AI-generated questions. - Remote proctoring and identity verification
during exams. - Parent/guardian portal. - Tuition fee collection,
invoices, and payment gateway. - SMS and WhatsApp notifications. -
Custom domains for every tenant. - Advanced timetable and room
scheduling. - Separate database per tenant. - Microservices
architecture.

The architecture should not block these features, but they should not
delay the first usable release.

## 17. Open Decisions to Resolve Before Implementation

1.  **Tenant model:** Can one tenant have multiple teachers, or is the
    first commercial version strictly one owner/teacher per portal?
2.  **Student login:** Must every student use Google, or should teachers
    be able to invite students with email/password or a one-time
    activation link?
3.  **Portal URL:** Use subdomains, path-based URLs, or both?
4.  **Teacher invitations:** Should tenant owners be able to invite
    additional teachers in the MVP?
5.  **Attendance rules:** Can there be multiple attendance sessions per
    class per day? How are holidays and excused absences counted?
6.  **Exam policy:** Are late submissions allowed? Can students re-enter
    an exam? Can teachers reopen an attempt?
7.  **Question types:** Which question types are mandatory for the first
    exam release?
8.  **Result policy:** Can results be published to selected students, or
    only to the entire class?
9.  **Branding:** Which customizations are available on the free/basic
    plan versus paid plans?
10. **Commercial model:** Monthly subscription, yearly subscription,
    student-count tiers, or a per-portal fee?
11. **Target market:** Bangladesh only initially, or international
    tenants from launch?
12. **Data residency:** Are there country-specific requirements for
    where student data must be stored?
13. **Expected scale:** Estimated tenants, students per tenant, and peak
    concurrent exam participants?
14. **Email provider:** Which transactional email service and sender
    domain will be used?

Record decisions in lightweight Architecture Decision Records (ADRs)
before they become embedded in code.

## 18. Repository and Account Setup

-   Create the project repository using the personal GitHub account
    associated with `alihaiderakib@gmail.com`.
-   Use a descriptive repository name, for example
    `tuition-management-platform`.
-   Keep the repository private during early development unless there is
    a deliberate decision to open-source it.
-   Configure Git author name and email locally for this repository
    using the user's preferred Git identity.
-   Enable branch protection for the main branch.
-   Require pull requests and automated checks before merging.
-   Add `.env.example`, but never commit `.env`, OAuth secrets, database
    passwords, service-role keys, or production credentials.
-   Add a README containing setup, migration, seed, test, and deployment
    instructions.

The email address identifies the intended account preference only. The
developer must sign in to GitHub and Google in their own browser and
configure credentials securely; the application should never ask for the
user's GitHub password.

## 19. Definition of Done

A feature is complete when: - Its acceptance criteria are met. - Input
validation and authorization are implemented server-side. - Tenant
isolation is verified. - Relevant unit/integration/end-to-end tests
pass. - Database changes have migrations. - Error and empty states are
handled. - The UI is responsive and accessible for the workflow. - No
secrets or sensitive data are exposed in logs or responses. -
Documentation is updated. - The change is reviewed and merged through
the agreed Git workflow.

## 20. Recommended Immediate Next Steps

1.  Confirm the open decisions in Section 17, especially tenant model,
    student login, and portal URL strategy.
2.  Create the GitHub repository under the intended personal account.
3.  Initialize the Next.js TypeScript application.
4.  Add local PostgreSQL through Docker Compose.
5.  Choose and configure the ORM and migration workflow.
6.  Implement the identity, tenant, and membership schema before
    building attendance or exam features.
7.  Build and test Google sign-in plus tenant onboarding as the first
    end-to-end vertical slice.
8.  Add a CI pipeline for linting, type checking, tests, and migration
    validation.

------------------------------------------------------------------------

**Project principle:** Build one secure, configurable, multi-tenant
platform---not a separate application for each teacher. Tenant
isolation, identity, and authorization must be foundational design
constraints from the first commit.
