# Implementation Plan

## Architecture Decisions

1. Modular monolith with Java 21, Spring Boot 3, PostgreSQL, and a React/TypeScript/Vite frontend.
2. Session-based browser authentication with environment-configured local bootstrap credentials.
3. Optional Google and Microsoft OAuth2 providers.
4. Package-by-feature backend modules and feature-based frontend modules.
5. Shared records table with JSONB payloads and immutable published form versions.
6. Safe backend formula AST parser; backend calculations are authoritative.
7. Parameterized, allowlisted dynamic report queries.
8. Flyway migrations and Docker Compose for local operation.

## Phase 1: Foundation

- Initialize Maven backend and Vite frontend.
- Add PostgreSQL and Flyway configuration.
- Add common DTOs, exception handling, OpenAPI, and security foundation.
- Add identity, application, form, record, report, audit base migrations.
- Add architecture, database, API, environment, Docker, and setup documentation.
- Verify backend and frontend compile and the database connects.

## Phase 2: Authentication and Applications

- Implement local login, logout, session, CSRF, bootstrap account, and `/auth/me`.
- Implement platform roles and application memberships.
- Implement application CRUD, lifecycle, and authorization.
- Build login and application workspace screens.
- Add service and integration tests.

## Phase 3: Form Builder

- Implement form CRUD and immutable versions.
- Implement field schema DTOs and JSONB persistence.
- Implement three-panel dnd-kit designer and live preview.
- Implement dynamic React Hook Form/Zod renderer.
- Add publish and version compatibility behavior.
- Add renderer, designer, and form service tests.

## Phase 4: Formula Engine

- Implement tokenizer, AST, parser, evaluator, type checking, and allowlist.
- Detect cycles and resolve dependencies topologically.
- Implement formula preview API and live frontend preview.
- Recalculate formulas during record create/update.
- Add parser security, type, dependency, and arithmetic tests.

## Phase 5: Record Management

- Implement record CRUD, validation, optimistic locking, and unique constraints.
- Implement server-side search, filtering, sorting, and pagination.
- Implement record create/edit/detail UI.
- Add integration tests for CRUD and authorization.

## Phase 6: Reports

- Implement report configurations and dynamic parameterized queries.
- Implement table, summary, and aggregation execution.
- Implement report builder and TanStack Table preview.
- Add report filter and aggregation tests.

## Phase 7: Dashboards and Administration

- Implement dashboard widgets and Recharts visualizations.
- Implement user management, role assignment, statuses, and memberships.
- Implement audit logging and activity views.
- Complete permissions and sensitive-operation tests.

## Phase 8: Quality and Deployment

- Seed idempotent Inventory Management sample data.
- Add Playwright critical journeys.
- Optimize indexes and N+1 behavior.
- Run Testcontainers and backend/frontend test suites.
- Finalize Docker Compose, deployment, environment, architecture, testing, and setup documentation.
- Verify the complete workflow end to end.
