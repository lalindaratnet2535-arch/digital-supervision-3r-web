# RBAC / RLS — conservative Phase 2 design
| Domain | Admin | Director | Supervisor | Teacher |
|---|---|---|---|---|
| Identity | read management metadata | school read | own/assigned counterpart profile | own/assigned counterpart profile |
| Cycle/assignment | trusted provisioning only | school read; trusted write | assigned read | assigned read |
| Plan/video/reflection | none | submitted school read | submitted assigned read | own read/draft create/edit |
| Assessment | none | published school read | assigned published/own draft write | own published read |
| Video feedback | none | submitted school read | assigned read/write | own assigned read/write |
| Messages | none | none | assigned private | assigned private |
| Development | none | school read | assigned read | own read |
| Notifications | own | own | own | own |
| Audit | metadata read | none | none | none |
No client role self-promotion, deletion, file overwrite, or direct status publication. Single role and school per account except global admin. Director planning, account provisioning, submitting artifacts, publishing rubric scores, notification creation and development plan updates require a separately reviewed trusted Edge Function or RPC. Roles enforced from DB, not JWT user metadata. Inactive users denied supervision access; own profile/role metadata still readable. Completed cycles read-only for ordinary users; cancelled assignments hidden. No realtime publication yet. Reports must use authorized rows (no privileged views). Criteria are proposed 1–5 score range, no actual rubric seed. Video limits PDF 10 MiB, MP4 50 MiB subject to global limit; review consent, retention and longer videos before production.
