# RestoraX — Entity Relationship Diagram (Task 01)

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "id"
  PROFILES ||--o{ ORGANIZATIONS : "owner_user_id"
  ORGANIZATIONS ||--|| ORGANIZATION_SETTINGS : "organization_id"
  ORGANIZATIONS ||--o{ BRANCHES : "organization_id"
  ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERSHIPS : "organization_id"
  PROFILES ||--o{ ORGANIZATION_MEMBERSHIPS : "user_id"
  ORGANIZATION_MEMBERSHIPS ||--o{ MEMBERSHIP_BRANCHES : "membership_id"
  BRANCHES ||--o{ MEMBERSHIP_BRANCHES : "branch_id"
  ORGANIZATION_MEMBERSHIPS ||--o{ MEMBERSHIP_ROLES : "membership_id"
  ROLES ||--o{ MEMBERSHIP_ROLES : "role_id"
  ORGANIZATIONS ||--o{ ROLES : "organization_id (nullable for system roles)"
  ROLES ||--o{ ROLE_PERMISSIONS : "role_id"
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : "permission_code"
```
