# API Specification

All APIs use `/api/v1`, JSON request and response bodies, UTC timestamps, and `application/problem+json`-style standardized errors:

```json
{
  "timestamp": "2026-12-28T11:58:20Z",
  "status": 400,
  "errorCode": "VALIDATION_ERROR",
  "message": "Request validation failed",
  "fieldErrors": {
    "name": "Name is required"
  },
  "path": "/api/v1/applications"
}
```

## Authentication

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/login` | Local administrator or user login |
| POST | `/auth/logout` | End current session |
| GET | `/auth/me` | Current profile and effective permissions |
| GET | `/oauth2/authorization/{provider}` | OAuth2 flow |

## Applications

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/applications?page=&size=&search=&status=` | List accessible applications |
| POST | `/applications` | Create application |
| GET | `/applications/{applicationId}` | Application details |
| PUT | `/applications/{applicationId}` | Rename or update description |
| POST | `/applications/{applicationId}/publish` | Publish application |
| POST | `/applications/{applicationId}/archive` | Archive application |
| POST | `/applications/{applicationId}/restore` | Restore application |
| DELETE | `/applications/{applicationId}` | Delete only if authorized and no protected dependencies |

## Forms

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/applications/{applicationId}/forms` | List forms |
| POST | `/applications/{applicationId}/forms` | Create form |
| GET | `/forms/{formId}` | Get draft details |
| PUT | `/forms/{formId}` | Update form and draft schema |
| POST | `/forms/{formId}/publish` | Validate and publish an immutable version |
| GET | `/forms/{formId}/versions` | List version history |
| GET | `/forms/{formId}/versions/{version}` | Read a specific published/draft schema |

## Records

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/forms/{formId}/records?page=&size=&search=&sort=&filters=` | Search and list records |
| POST | `/forms/{formId}/records` | Create record against published form |
| GET | `/records/{recordId}` | Read a record |
| PUT | `/records/{recordId}` | Optimistically update a record |
| DELETE | `/records/{recordId}` | Delete a record |

`POST` and `PUT` return the server-calculated payload. Formula fields are ignored from client values and recalculated by the backend.

## Reports

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/applications/{applicationId}/reports` | List reports |
| POST | `/applications/{applicationId}/reports` | Create report |
| GET | `/reports/{reportId}` | Read report configuration |
| PUT | `/reports/{reportId}` | Update report configuration |
| POST | `/reports/{reportId}/execute` | Execute table/grid query |
| POST | `/reports/{reportId}/aggregate` | Execute configured aggregation |

Execution requests accept a bounded filter list, sort descriptor, and page parameters. Filter and sort identifiers are validated against the form schema. Unknown operators or field identifiers return `INVALID_REPORT_QUERY`.

## Users

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/users?page=&size=&search=&status=&role=` | List users |
| GET | `/users/{userId}` | Get user details |
| PUT | `/users/{userId}/roles` | Replace platform role assignments |
| PUT | `/users/{userId}/status` | Activate or deactivate user |
| PUT | `/users/{userId}/applications/{applicationId}/permissions` | Replace application permissions |

## Pagination

Collections use `page` and `size`. Defaults are `page=0`, `size=20`; maximum size is `100`. Responses include `items`, `page`, `size`, `totalElements`, and `totalPages`.

## Common Statuses

- `400 VALIDATION_ERROR`
- `401 UNAUTHORIZED`
- `403 FORBIDDEN`
- `404 NOT_FOUND`
- `409 CONFLICT`
- `422 INVALID_FORMULA`
- `422 INVALID_REPORT_QUERY`
- `429 COMPLEXITY_LIMIT_EXCEEDED`
- `500 INTERNAL_ERROR`
