// Internal test identities are non-deliverable aliases, not email mailboxes.
// Existing email login remains supported. Authorization always uses Auth UID and RLS.
export const usernamePattern=/^[a-z0-9][a-z0-9_-]{2,31}$/
export function usernameEmail(value:string):string|null{const name=value.trim().toLowerCase();return usernamePattern.test(name)?name+'@users.edumentor.invalid':null}
export function loginEmail(value:string):string|null{const input=value.trim();return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input)?input:usernameEmail(input)}
