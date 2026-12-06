# Hosted preview accounts — safe provisioning (not yet executed)
Use the official Auth Admin API only; do not insert directly into managed auth tables. The ChatGPT connector cannot call createUser directly. No hosted credentials have been created or committed by this change.

Option A: in Supabase Dashboard > Authentication > Users > Add user > Create new user, create synthetic users with distinct strong passwords and auto-confirm if needed. Planned emails (reserved example.com, no email recovery): edumentor-admin@example.com, edumentor-director@example.com, edumentor-supervisor@example.com, edumentor-teacher@example.com. Do not use these accounts with real records. After creation, populate public.profiles and public.user_roles via trusted administration. Set school_id null only for admin; all other roles must be assigned to a synthetic school. Never use editable metadata for authorization.

Option B: from a PRIVATE local clone, run npm ci, create .env.preview.local (ignored by Git) using the template below; enter actual keys/passwords only locally. Do not paste secrets into chat or GitHub Actions logs. Run node --env-file=.env.preview.local scripts/provision-preview.mjs. Script refuses projects with existing users/schools/profiles/roles/assignments, creates one school, four roles and a synthetic active assignment, tests actual hosted email/password login and role lookup; no secret output. If interrupted, inspect partial records before retrying. Delete local env file securely after use.
```dotenv
PREVIEW_PROVISION_CONFIRM=CREATE_SYNTHETIC_ACCOUNTS
PREVIEW_SUPABASE_URL=https://ejnbplfnxbjgfjirmkbf.supabase.co
PREVIEW_SUPABASE_SECRET_KEY=
PREVIEW_SUPABASE_PUBLISHABLE_KEY=
PREVIEW_PASSWORD_ADMIN=
PREVIEW_PASSWORD_DIRECTOR=
PREVIEW_PASSWORD_SUPERVISOR=
PREVIEW_PASSWORD_TEACHER=
```
Before real participant data, disable synthetic roles and revoke sessions, verify consent, storage and lifecycle guards. No participant records in Git.
