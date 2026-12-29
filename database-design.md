# Database Design

## Conventions

- PostgreSQL 16+ is the primary database.
- UUID primary keys use `UUID`.
- Every table includes `created_at` and `updated_at` unless explicitly noted.
- Hibernate schema creation is disabled; Flyway owns migrations.
- JSONB is used only for dynamic schemas, payloads, configuration, and non-sensitive audit metadata.
- Optimistic locking is implemented with `version` for mutable entities.

## Tables

### Identity and Access

`users`

- `id UUID PK`
- `username` varchar unique nullable for OAuth-only users
- `email` varchar not null unique
- `display_name`
- `password_hash` nullable
- `status` (`ACTIVE`, `INACTIVE`)
- `version`
- timestamps

`oauth_accounts`

- `id UUID PK`
- `user_id UUID FK users`
- `provider` (`GOOGLE`, `MICROSOFT`, `LOCAL`)
- `provider_subject`
- unique `(provider, provider_subject)`

`roles`: platform roles (`ADMIN`, `BUILDER`, `VIEWER`).

`permissions`: stable permission keys (`APPLICATION_CREATE`, `APPLICATION_EDIT`, `APPLICATION_DELETE`, `FORM_DESIGN`, `FORM_PUBLISH`, `RECORD_CREATE`, `RECORD_READ`, `RECORD_UPDATE`, `RECORD_DELETE`, `REPORT_CREATE`, `REPORT_VIEW`, `USER_MANAGE`).

`user_roles`, `role_permissions`, `application_memberships`, and `application_permissions` implement role and application-level access. Membership has unique `(application_id, user_id)` and application permissions have unique `(membership_id, permission)`.

### Applications

`applications`

- `id UUID PK`
- `name`
- `description`
- `status` (`DRAFT`, `PUBLISHED`, `ARCHIVED`)
- `created_by`, `updated_by`
- `version`
- timestamps

Unique case-insensitive application names are enforced with a lower-case expression index.

### Forms

`forms`

- `id UUID PK`
- `application_id UUID FK applications`
- `name`
- `description`
- `current_draft_version`
- `published_version`
- `status`
- `version`
- timestamps

`form_versions`

- `id UUID PK`
- `form_id UUID FK forms`
- `version_number`
- `schema_json JSONB`
- `status` (`DRAFT`, `PUBLISHED`)
- `published_at`
- timestamps
- unique `(form_id, version_number)`

`form_fields`

- `id UUID PK`
- `form_version_id UUID FK form_versions`
- `field_key` stable identifier
- `label`
- `field_type`
- `configuration_json JSONB`
- `display_order`
- unique `(form_version_id, field_key)`

### Records

`records`

- `id UUID PK`
- `application_id UUID FK applications`
- `form_id UUID FK forms`
- `form_version` integer
- `payload JSONB`
- `created_by`, `updated_by`
- `version`
- timestamps
- foreign key `(form_id, form_version)` to form versions

Indexes include application/form, updated timestamps, GIN on payload, and report-specific expression indexes added only after field usage is measured.

### Reports

`reports`

- `id UUID PK`
- `application_id UUID FK applications`
- `form_id UUID FK forms`
- `name`
- `report_type` (`TABLE`, `SUMMARY`, `DASHBOARD`)
- `configuration_json JSONB`
- `version`
- timestamps

`report_configurations` stores saved views as configuration snapshots when a report is versioned by design.

### Dashboards and Auditing

`dashboard_widgets` stores widget configuration and linked report IDs. `audit_logs` stores actor, action, resource type, resource ID, timestamp, and JSONB metadata. `application_activity` is a denormalized recent-activity projection updated transactionally or by application event handling.

## Required Constraints

- Cascade delete is avoided for submitted records and audit history; archive or reject dependent deletes.
- Form and report foreign keys enforce application ownership.
- Record payload validation remains at application boundaries and is revalidated on read where the old version lacks newly required fields.
- Dynamic unique fields use `(form_id, form_version, field_key, extracted payload value)` expression indexes where field types and version compatibility allow it. The migration and query engine must document exact casting.
- All protected mutations use optimistic locking or explicit conflict checks.

## Migration Plan

1. `V1__identity.sql`
2. `V2__applications.sql`
3. `V3__forms.sql`
4. `V4__records.sql`
5. `V5__reports_dashboards.sql`
6. `V6__audit.sql`
7. `V7__seed_inventory.sql`
