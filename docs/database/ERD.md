# ER diagram — Phase 2
```mermaid
erDiagram
 AUTH_USERS ||--o| PROFILES : identity
 PROFILES ||--o| USER_ROLES : membership
 SCHOOLS o|--o{ USER_ROLES : scope
 SCHOOLS ||--o{ SUPERVISION_CYCLES : schedules
 SUPERVISION_CYCLES ||--o{ SUPERVISION_ASSIGNMENTS : includes
 PROFILES ||--o{ SUPERVISION_ASSIGNMENTS : teacher
 PROFILES ||--o{ SUPERVISION_ASSIGNMENTS : supervisor
 SUPERVISION_ASSIGNMENTS ||--o{ LESSON_PLANS : contains
 SUPERVISION_ASSIGNMENTS ||--o{ TEACHING_VIDEOS : contains
 TEACHING_VIDEOS ||--o{ VIDEO_COMMENTS : feedback
 PROFILES ||--o{ VIDEO_COMMENTS : author
 SUPERVISION_ASSIGNMENTS ||--o{ ASSESSMENTS : evaluated
 PROFILES ||--o{ ASSESSMENTS : assessor
 ASSESSMENTS ||--o{ ASSESSMENT_SCORES : scores
 ASSESSMENT_CRITERIA ||--o{ ASSESSMENT_SCORES : criterion
 SUPERVISION_ASSIGNMENTS ||--o{ REFLECTIONS : reflection
 SUPERVISION_ASSIGNMENTS ||--o{ DEVELOPMENT_PLANS : followup
 SUPERVISION_ASSIGNMENTS ||--o{ MESSAGES : conversation
 PROFILES ||--o{ MESSAGES : sender
 PROFILES ||--o{ NOTIFICATIONS : recipient
 SUPERVISION_ASSIGNMENTS o|--o{ NOTIFICATIONS : context
```
Audit logs retain actor/entity UUIDs without foreign keys for historical integrity. Storage objects linked to generated object paths (not database FK).
