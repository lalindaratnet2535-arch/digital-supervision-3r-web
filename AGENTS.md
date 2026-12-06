# Development rules
Read authorized research repo README, AGENTS and system requirements/traceability before coding. Check Drive latest when requirements change. Inspect current code and database schema before migrations.
Use Thai responsive accessible UI, React/TypeScript/Vite/Tailwind and Supabase. Roles: Admin, Director, Supervisor, Teacher; access scoped by school and assignment.
RLS on all exposed tables; least privilege grants; no user-editable metadata as authorization; private storage; publishable key only in frontend. No service role or secret keys or real teacher/student data in Git. Use synthetic fixtures.
Use branches, PRs, lockfile, typecheck/build/test and negative authorization tests. Never deploy or modify production data without authorization. Record research-version distinction and actual test evidence.
