# Low-Code Application Builder Platform
## AI Agent Master Development Specification

## 1. Project Overview

Build a production-oriented, multi-user, low-code application development platform inspired by Zoho Creator.

The platform must allow non-developers and developers to create business applications using a visual interface without writing application code.

Users should be able to:

1. Create and manage applications.
2. Design dynamic forms using drag-and-drop field components.
3. Configure field properties, validations and formulas.
4. Enter, view, edit and delete records.
5. Create configurable reports and dashboards.
6. Filter, sort, search and aggregate records.
7. Manage users, roles and application-level permissions.
8. Publish applications for other users to access.

The platform should provide a clean, modern and intuitive user experience.

**Important:** This is not merely a CRUD application. It is a reusable low-code platform where application schemas, form definitions, records and reports are dynamically configurable.

The architecture must support adding new field types, formula functions, report types and integrations without major architectural changes.

---

# 2. Technology Stack

Use the following technologies.

## 2.1 Backend

- Java 21 LTS.
- Spring Boot 3.x.
- Maven.
- Spring Web.
- Spring Data JPA.
- Spring Security.
- Spring Security OAuth2 Client.
- Bean Validation.
- PostgreSQL.
- Hibernate.
- Flyway database migrations.
- Jackson for JSON serialization.
- Springdoc OpenAPI.
- JUnit 5.
- Mockito.
- Testcontainers.

Follow a modular, domain-oriented architecture.

Avoid unnecessary microservices. Start with a modular monolith.

## 2.2 Frontend

- React.
- TypeScript with strict mode.
- Vite.
- Tailwind CSS.
- shadcn/ui.
- React Router.
- TanStack Query.
- TanStack Table.
- React Hook Form.
- Zod.
- dnd-kit for drag-and-drop functionality.
- Recharts for dashboards and visualizations.
- Lucide icons.

Use reusable components and a consistent design system.

## 2.3 Database

PostgreSQL is the primary database.

Use:

- Relational tables for platform metadata and relationships.
- JSONB for dynamic form schemas and record payloads.
- Appropriate foreign keys and unique constraints.
- Database indexes for frequently queried fields.
- Optimistic locking where concurrent modifications are possible.
- Flyway for version-controlled database migrations.

Do not create separate database tables for every user-created form.

---

# 3. Architecture and Design Principles

Follow these principles:

1. Modular monolith architecture.
2. Clear separation of controller, service, repository and domain responsibilities.
3. DTO-based REST APIs.
4. Never expose JPA entities directly through API responses.
5. Centralized exception handling.
6. Consistent validation and error responses.
7. Transaction management at service boundaries.
8. Database migrations must be reproducible.
9. Configuration must use environment variables.
10. Application-level authorization must be enforced on the backend.
11. Avoid business logic in React components.
12. Avoid hardcoded form definitions and report configurations.
13. Use dependency injection and interfaces where they provide meaningful extensibility.
14. Avoid overengineering and unnecessary abstractions.

Use package-by-feature organization rather than grouping the entire backend only by technical layer.

Suggested backend structure:

backend/
  src/main/java/com/platform/
    auth/
    user/
    workspace/
    application/
    form/
    formula/
    record/
    report/
    dashboard/
    permission/
    audit/
    common/
    config/

Each module should own its controllers, services, repositories, DTOs and domain logic where applicable.

---

# 4. Authentication and User Management

## 4.1 Authentication

Implement authentication using Spring Security.

Supported authentication methods:

- Google OAuth2 / OpenID Connect.
- Microsoft OAuth2 / OpenID Connect.
- Local administrator bootstrap for initial installation.

Authentication requirements:

- Secure login and logout.
- User profile management.
- Session expiration and renewal.
- Secure HTTP-only cookies.
- CSRF protection.
- OAuth2 account linking.
- Account activation and deactivation.
- Prevent duplicate accounts across authentication providers where possible.

Prefer secure session-based authentication for the browser application. Keep the authentication design extensible for JWT-based API clients in the future.

## 4.2 User Roles

Platform-level roles:

- ADMIN
- BUILDER
- VIEWER

Support application-specific permissions independently of global roles.

Suggested permissions:

- APPLICATION_CREATE
- APPLICATION_EDIT
- APPLICATION_DELETE
- FORM_DESIGN
- FORM_PUBLISH
- RECORD_CREATE
- RECORD_READ
- RECORD_UPDATE
- RECORD_DELETE
- REPORT_CREATE
- REPORT_VIEW
- USER_MANAGE

Implement role-based access control with application-level permission assignments.

## 4.3 User Management Console

Provide screens for:

- Listing users.
- Searching and filtering users.
- Viewing user details.
- Activating and deactivating users.
- Assigning platform roles.
- Granting application access.
- Managing application-specific permissions.

---

# 5. Application Management

An application represents a business workspace.

Users must be able to:

- Create applications.
- Rename applications.
- Update descriptions.
- View application details.
- Archive applications.
- Restore archived applications.
- Delete applications according to authorization rules.
- Switch between applications.

Each application can contain:

- Multiple forms.
- Multiple reports.
- Dashboards.
- Application users.
- Application permissions.

## Application Lifecycle

Support:

- DRAFT
- PUBLISHED
- ARCHIVED

Provide an application dashboard displaying:

- Application name and description.
- Forms.
- Reports.
- Record counts.
- Recent activity.
- Quick Add Record actions.

---

# 6. Dynamic Form Builder

This is one of the most important modules.

Build a visual drag-and-drop form designer.

## 6.1 Form Management

Users should be able to:

- Create forms.
- Rename forms.
- Configure descriptions.
- Add fields.
- Edit field definitions.
- Reorder fields.
- Duplicate fields.
- Delete fields.
- Preview forms.
- Save drafts.
- Publish form versions.

## 6.2 Supported Field Types

Implement:

| Field Type | Configuration |
|---|---|
| TEXT | Length, placeholder, default value |
| TEXTAREA | Rows, maximum length |
| NUMBER | Integer/decimal, min, max, precision |
| DATE | Minimum and maximum date |
| DATETIME | Date and time constraints |
| BOOLEAN | Checkbox, default value |
| SELECT | Configurable dropdown options |
| MULTI_SELECT | Multiple selectable options |
| EMAIL | Email validation |
| PHONE | Phone validation |
| URL | URL validation |
| FORMULA | Expression, return type, dependencies |

Every field should support applicable properties:

- Field name.
- Display label.
- Description.
- Field type.
- Required.
- Unique.
- Read-only.
- Default value.
- Placeholder.
- Display order.
- Validation rules.
- Visibility configuration.

Field identifiers must remain stable even if display labels are changed.

## 6.3 Form Schema Storage

Store the form schema in JSONB while maintaining relational field metadata.

Maintain schema versions.

Each form must support:

- Draft schema.
- Published schema.
- Schema version number.
- Version history.
- Change tracking.

Do not silently invalidate previously submitted records when a form changes.

Define explicit compatibility and migration rules for field changes.

## 6.4 Dynamic Form Renderer

Generate record entry forms dynamically from published form definitions.

The renderer must:

- Display fields in configured order.
- Render the correct input component.
- Apply validation rules.
- Display validation errors.
- Support default values.
- Support read-only fields.
- Support formula fields.
- Support conditional visibility.
- Support edit and create modes.
- Display loading and submission states.

Use React Hook Form and Zod where appropriate.

---

# 7. Formula Evaluation Engine

Build an independent formula evaluation module.

Do not use JavaScript eval(), arbitrary scripting or unrestricted expression execution.

Implement a safe expression parser using a tokenizer and Abstract Syntax Tree (AST), or a suitable restricted expression-engine library.

## 7.1 Supported Operators

- Addition (+)
- Subtraction (-)
- Multiplication (*)
- Division (/)
- Modulo (%)
- Comparison operators.
- Equality operators.
- Logical operators.
- Parentheses.

## 7.2 Supported Functions

Mathematical:

- ROUND()
- CEIL()
- FLOOR()
- ABS()
- MIN()
- MAX()

Conditional:

- IF()
- AND()
- OR()
- NOT()

String:

- CONCAT()
- UPPER()
- LOWER()
- TRIM()
- LENGTH()

Date:

- TODAY()
- NOW()
- DATE_DIFF()

Implement clearly documented argument and return types.

## 7.3 Formula Examples

Quantity * UnitPrice

ROUND(Quantity * UnitPrice, 2)

IF(Quantity > 10, Quantity * 0.9, Quantity)

CONCAT(FirstName, " ", LastName)

## 7.4 Formula Execution Requirements

- Evaluate formulas on the backend.
- Support live frontend previews.
- Validate formulas when saving the form schema.
- Validate referenced field names.
- Detect circular dependencies.
- Resolve formula dependencies in the correct order.
- Support formula return types.
- Handle division by zero.
- Handle null values.
- Handle invalid expressions.
- Prevent arbitrary method invocation and code execution.
- Enforce reasonable expression complexity limits.

Backend calculations are authoritative.

Store calculated values in the submitted record payload for consistent reporting.

When formula definitions change, provide a controlled record recalculation mechanism.

---

# 8. Record Management

Records represent user-submitted data for a particular form.

Implement complete CRUD functionality.

## 8.1 Required Operations

- Create record.
- View record.
- List records.
- Update record.
- Delete record.
- Search records.
- Filter records.
- Sort records.
- Paginate records.

## 8.2 Record Persistence

Use a shared records table.

Suggested columns:

- id
- application_id
- form_id
- form_version
- payload JSONB
- created_by
- updated_by
- created_at
- updated_at
- version

Store dynamic field values in JSONB.

Keep system metadata relational.

Formula values must be recalculated and validated on the backend before persistence.

## 8.3 Record Validation

Validate:

- Required fields.
- Data types.
- Numeric constraints.
- String length.
- Email and URL formats.
- Select option validity.
- Unique field constraints.
- Formula results.
- Application and form permissions.

Unique constraints must be enforced safely under concurrent requests, not merely checked in application code.

---

# 9. Report Builder

Reports are configurable views over records belonging to a particular form.

Users must be able to create and save multiple reports.

## 9.1 Report Types

Implement:

1. Table/Grid report.
2. Summary report.
3. Dashboard-oriented aggregation report.

## 9.2 Table/Grid Reports

Allow users to:

- Select visible columns.
- Reorder columns.
- Hide and show columns.
- Resize columns.
- Configure sorting.
- Search records.
- Apply filters.
- Save report configurations.

Supported filters:

- Equals.
- Not equals.
- Contains.
- Starts with.
- Greater than.
- Less than.
- Between.
- Date range.
- Is empty.
- Is not empty.

Support sorting:

- Ascending.
- Descending.

Implement server-side pagination, sorting and filtering.

## 9.3 Aggregations

Support:

- COUNT
- SUM
- AVG
- MIN
- MAX

Only allow compatible operations for each field type.

## 9.4 Dynamic Query Engine

Build a reusable report query service.

Requirements:

- Generate safe parameterized SQL.
- Validate field identifiers against published form schemas.
- Allow only supported operators.
- Prevent SQL injection.
- Support JSONB extraction and type conversion.
- Handle formula fields.
- Support multiple filter conditions.
- Support pagination and sorting.
- Return total record counts.
- Provide aggregation results.

Do not concatenate untrusted user input into SQL.

Use indexes and query optimizations for frequently accessed fields.

---

# 10. Dashboard and Visualizations

Provide a dashboard for each application.

Include configurable widgets:

- Total records.
- Record counts by category.
- Numeric summaries.
- Recent records.
- Aggregated data.
- Charts.

Support:

- Bar charts.
- Line charts.
- Pie charts.

Allow users to select the underlying form, field and aggregation.

Use Recharts for frontend visualizations.

---

# 11. Database Schema

Design a normalized relational schema.

Suggested tables:

### Identity and Access

- users
- oauth_accounts
- roles
- permissions
- user_roles
- role_permissions
- application_memberships
- application_permissions

### Application

- applications

### Form

- forms
- form_versions
- form_fields

### Records

- records

### Reports

- reports
- report_configurations

### Additional Platform Features

- audit_logs
- application_activity
- dashboard_widgets

Include:

- Primary keys.
- Foreign keys.
- Unique constraints.
- Appropriate indexes.
- Created and updated timestamps.
- Optimistic locking where necessary.

Use UUID identifiers for platform entities.

Document important relationships and constraints.

Use Flyway migrations for all schema changes.

Do not rely on Hibernate automatic schema creation in production.

---

# 12. REST API Design

Use versioned REST endpoints.

Base path:

/api/v1

Suggested endpoints:

## Authentication

POST /auth/logout
GET /auth/me

OAuth2 login endpoints should follow Spring Security conventions.

## Applications

GET /applications
POST /applications
GET /applications/{applicationId}
PUT /applications/{applicationId}
DELETE /applications/{applicationId}

## Forms

GET /applications/{applicationId}/forms
POST /applications/{applicationId}/forms
GET /forms/{formId}
PUT /forms/{formId}
POST /forms/{formId}/publish
GET /forms/{formId}/versions

## Records

GET /forms/{formId}/records
POST /forms/{formId}/records
GET /records/{recordId}
PUT /records/{recordId}
DELETE /records/{recordId}

## Reports

GET /applications/{applicationId}/reports
POST /applications/{applicationId}/reports
GET /reports/{reportId}
PUT /reports/{reportId}
POST /reports/{reportId}/execute
POST /reports/{reportId}/aggregate

## User Management

GET /users
GET /users/{userId}
PUT /users/{userId}/roles
PUT /users/{userId}/status

Implement appropriate pagination and filtering parameters.

Standardize error responses using a consistent structure containing:

- timestamp
- status
- errorCode
- message
- fieldErrors
- path

Use Springdoc OpenAPI to document all APIs.

---

# 13. Frontend Application Design

Build a modern SaaS-style interface.

Use a consistent design system.

Design principles:

- Clean and minimal.
- Responsive layout.
- Light theme as default.
- Optional dark theme.
- Subtle glassmorphism where appropriate.
- Consistent spacing.
- Clear typography.
- Accessible components.
- Proper loading and empty states.
- Meaningful error messages.

## 13.1 Main Navigation

Provide:

- Workspace switcher.
- Application navigation.
- Forms.
- Reports.
- Dashboards.
- User management.
- Settings.
- User profile.

## 13.2 Application Builder Screen

The builder should have:

- Application sidebar.
- Form and report navigation.
- Main workspace.
- Context-sensitive configuration panel.

## 13.3 Form Designer Screen

Use a three-panel design:

LEFT:
Available field components.

CENTER:
Drag-and-drop form canvas.

RIGHT:
Selected field configuration.

Include:

- Add field.
- Reorder fields.
- Edit properties.
- Delete fields.
- Formula editor.
- Live preview.
- Save draft.
- Publish.

## 13.4 Record Entry Screen

Generate the form dynamically.

Provide:

- Create record.
- Edit record.
- View record.
- Delete confirmation.
- Validation messages.
- Save and cancel actions.

## 13.5 Report Builder Screen

Provide:

- Field selection.
- Column configuration.
- Filter builder.
- Sorting configuration.
- Aggregation configuration.
- Report preview.
- Save report.

## 13.6 User Management Screen

Provide:

- User table.
- Search and filters.
- Role assignment.
- Application access management.
- Account status controls.

---

# 14. Security Requirements

Security is mandatory.

Implement:

- Authentication and authorization.
- Application-level access checks.
- Form-level permissions where applicable.
- CSRF protection.
- Secure session management.
- Input validation.
- SQL injection prevention.
- XSS prevention.
- Secure OAuth2 configuration.
- Password and secret management.
- Audit logging for sensitive operations.

Never trust applicationId, formId or recordId supplied by the frontend without checking authorization.

Prevent users from accessing records belonging to applications they cannot access.

Do not expose sensitive configuration or credentials in API responses or frontend source code.

---

# 15. Performance and Scalability

Design for future growth.

Requirements:

- Server-side pagination.
- Efficient JSONB queries.
- Appropriate database indexes.
- Avoid N+1 queries.
- Use database transactions appropriately.
- Support concurrent record updates.
- Avoid loading all records into the browser.
- Set reasonable request payload limits.
- Implement query complexity and execution limits for report operations.

Keep the architecture extensible without prematurely introducing distributed systems.

---

# 16. Audit and Activity Tracking

Track important activities:

- Application creation and updates.
- Form schema modifications.
- Form publishing.
- Record creation.
- Record modification.
- Record deletion.
- Permission changes.
- User status changes.

Store:

- Actor.
- Action.
- Resource type.
- Resource identifier.
- Timestamp.
- Relevant metadata.

Avoid logging sensitive record contents unnecessarily.

---

# 17. Sample Application and Seed Data

The application must work with sample data after local installation.

Create an initial sample application:

**Inventory Management**

Forms:

### Products

- ProductName
- SKU
- Category
- UnitPrice
- StockQuantity
- ReorderLevel
- StockValue (formula)

Formula:

StockQuantity * UnitPrice

### Suppliers

- SupplierName
- Email
- Phone
- Address

### Orders

- OrderNumber
- Supplier
- OrderDate
- Quantity
- UnitPrice
- TotalAmount (formula)

Formula:

Quantity * UnitPrice

Create sample records and reports.

Reports:

- All Products.
- Low Stock Products.
- Inventory Valuation.
- Supplier Directory.
- Order Summary.

Seed data must be idempotent and suitable for development environments.

---

# 18. Testing Strategy

Write automated tests for all important business logic.

## Backend

- Unit tests for services.
- Formula parser tests.
- Formula dependency tests.
- Formula security tests.
- Record validation tests.
- Record CRUD integration tests.
- Report filtering tests.
- Aggregation tests.
- Authorization tests.
- Repository tests.

Use Testcontainers with PostgreSQL for database integration tests.

## Frontend

- Component tests.
- Form renderer tests.
- Form designer tests.
- Formula preview tests.
- Report filtering tests.
- API integration tests.

Use Playwright for end-to-end testing of critical user journeys.

Critical user journeys:

1. Login.
2. Create an application.
3. Create a form.
4. Add and configure fields.
5. Create a formula.
6. Publish the form.
7. Submit records.
8. Edit and delete records.
9. Create a report.
10. Filter and aggregate records.

---

# 19. Development and Execution Instructions

Provide:

- README.md
- Architecture documentation.
- Database schema documentation.
- API documentation.
- Environment variable reference.
- Local setup guide.
- Testing guide.
- Deployment guide.

Required environment variables:

DATABASE_URL
DATABASE_USERNAME
DATABASE_PASSWORD

GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET

MICROSOFT_CLIENT_ID
MICROSOFT_CLIENT_SECRET

APP_BASE_URL
FRONTEND_URL

SESSION_SECRET (if applicable)

Do not commit secrets.

Provide Docker Compose configuration for:

- PostgreSQL.
- Backend.
- Frontend.

The application should be runnable locally with minimal setup.

---

# 20. Implementation Strategy

Do not attempt to implement the entire platform in one uncontrolled code-generation step.

Work in the following increments.

## Phase 1: Architecture and Foundation

- Review requirements.
- Define architecture.
- Design database schema.
- Define API contracts.
- Set up Spring Boot.
- Set up React and TypeScript.
- Configure PostgreSQL.
- Configure Flyway.
- Implement common error handling.
- Configure authentication foundation.

Deliverable: Running application with database connectivity and documented architecture.

## Phase 2: Authentication and Application Management

- Implement authentication.
- Implement user management.
- Implement roles and permissions.
- Implement application CRUD.
- Build workspace UI.

Deliverable: Authenticated users can create and manage applications.

## Phase 3: Dynamic Form Builder

- Implement form metadata.
- Implement schema versioning.
- Implement field configuration.
- Implement drag-and-drop designer.
- Implement dynamic form renderer.
- Implement form publishing.

Deliverable: Users can visually create, configure and publish working forms.

## Phase 4: Formula Engine

- Implement parser.
- Implement AST.
- Implement type checking.
- Implement dependency resolution.
- Implement formula preview.
- Implement backend calculation.
- Implement circular dependency detection.

Deliverable: Formula fields work reliably on both frontend preview and backend record persistence.

## Phase 5: Record Management

- Implement record persistence.
- Implement dynamic validation.
- Implement record CRUD.
- Implement search and pagination.
- Implement formula recalculation.

Deliverable: Complete working dynamic record management.

## Phase 6: Reporting

- Implement report configuration.
- Implement dynamic query builder.
- Implement filters.
- Implement sorting.
- Implement pagination.
- Implement aggregations.
- Implement report UI.

Deliverable: Users can create, save and execute configurable reports.

## Phase 7: Dashboards and Administration

- Implement dashboard widgets.
- Implement charts.
- Complete user management.
- Implement audit logging.
- Improve permissions.

Deliverable: Complete initial platform experience.

## Phase 8: Quality and Deployment

- Execute automated tests.
- Fix security issues.
- Optimize database queries.
- Verify all critical workflows.
- Finalize documentation.
- Provide Docker-based deployment.

Deliverable: Tested, documented and deployable application.

---

# 21. Mandatory AI Agent Working Rules

These instructions must be followed throughout development.

1. First inspect the existing repository before creating or modifying files.
2. If the repository is empty, initialize the project structure.
3. Do not overwrite existing working functionality without understanding its purpose.
4. Start by producing architecture.md, database-design.md and api-specification.md.
5. Implement one complete functional module at a time.
6. Keep both backend and frontend buildable after each development phase.
7. Do not create fake APIs or hardcoded responses to simulate completed functionality.
8. Do not use TODO comments as substitutes for core implementations.
9. Do not leave core functionality as placeholder methods.
10. Do not silently skip requirements.
11. Add automated tests alongside implementation.
12. Run relevant tests and builds after each phase.
13. Fix compilation and test failures before moving to the next phase.
14. Keep frontend and backend API contracts synchronized.
15. Use Flyway migrations for schema changes.
16. Never expose secrets or credentials.
17. Implement server-side authorization for every protected operation.
18. Do not implement unsafe dynamic SQL or arbitrary formula execution.
19. Do not duplicate business logic across multiple modules.
20. Document architectural decisions and significant trade-offs.

If a requirement is ambiguous, identify the ambiguity and make a reasonable, documented architectural decision instead of silently implementing an assumption.

If a requested feature cannot be completed within the current phase, explicitly report its status and dependencies.

---

# 22. Definition of Done

A feature is considered complete only when:

- Backend implementation exists.
- Frontend integration exists where applicable.
- Database persistence works.
- Input validation works.
- Authorization works.
- Error handling works.
- Automated tests pass.
- UI handles loading, empty and error states.
- Relevant documentation is updated.

A successful build alone does not mean a feature is complete.

The platform must demonstrate the complete workflow:

Create Application → Design Form → Configure Fields → Add Formula → Publish Form → Submit Records → Create Report → Filter Records → View Aggregations.

---

# 23. First Task for the AI Agent

Before writing implementation code:

1. Inspect the repository.
2. Analyze this specification.
3. Identify missing architectural decisions.
4. Propose the backend and frontend folder structures.
5. Design the complete PostgreSQL schema.
6. Define the API contracts.
7. Explain the formula engine architecture.
8. Identify security and performance risks.
9. Prepare a phased implementation checklist.
10. Document the decisions in the project documentation.

Present the architecture and implementation plan first.

After the architecture is established, begin implementation phase by phase.

**Final objective:** Deliver a functional, extensible, secure low-code application builder that allows users to visually create business applications, dynamically define forms, manage records, calculate formulas and generate reports without writing application code.