# Security acceptance gates
- Every exposed table has RLS and least-privilege grants; school/assignment scoped.
- Roles controlled by trusted server/admin, not editable profile attributes.
- Private files; storage object policies mirror authorization; short-lived signed links only when needed.
- Negative tests: unauthenticated access, cross-school/assignment access, self-promotion, file URL access, protected row modifications.
- Public repository holds code and synthetic data only; no research source documents, access tokens, student images, assessment records or database credentials.
- Edge Functions validate caller and scope before privileged operations.
- Record actual test results before deployment.
