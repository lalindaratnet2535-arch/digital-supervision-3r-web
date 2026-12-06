# Data dictionary — initial schema

Proposed application tables; no raw research data. UUID primary keys; UTC timestamps. SQL is authoritative. All fields below include type, constraint and default where applicable.

## schools

```sql
id uuid primary key default gen_random_uuid(), name text not null check (length(btrim(name)) between 1 and 200), active boolean not null default true, created_at timestamptz not null default now()
```

## profiles

```sql
id uuid primary key references auth.users(id) on delete restrict, display_name text not null check (length(btrim(display_name)) between 1 and 150), created_at timestamptz not null default now()
```

## user_roles

```sql
id uuid primary key default gen_random_uuid(), user_id uuid not null unique references public.profiles(id), school_id uuid references public.schools(id), role text not null check (role in ('admin','director','supervisor','teacher')), active boolean not null default true, created_at timestamptz not null default now(), check ((role='admin' and school_id is null) or (role<>'admin' and school_id is not null))
```

## supervision_cycles

```sql
id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id), title text not null check (length(btrim(title)) between 1 and 200), starts_on date not null, ends_on date not null, status text not null default 'planned' check (status in ('planned','active','closed')), created_at timestamptz not null default now(), check (ends_on>=starts_on)
```

## supervision_assignments

```sql
id uuid primary key default gen_random_uuid(), cycle_id uuid not null references public.supervision_cycles(id), teacher_id uuid not null references public.profiles(id), supervisor_id uuid not null references public.profiles(id), status text not null default 'assigned' check (status in ('assigned','in_progress','completed','cancelled')), created_at timestamptz not null default now(), check (teacher_id<>supervisor_id), unique(cycle_id,teacher_id,supervisor_id)
```

## lesson_plans

```sql
id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.supervision_assignments(id), title text not null check (length(btrim(title)) between 1 and 200), notes text not null default '' check (length(notes)<=10000), status text not null default 'draft' check (status in ('draft','submitted')), object_path text generated always as (assignment_id::text || '/' || id::text || '.pdf') stored unique, created_at timestamptz not null default now()
```

## teaching_videos

```sql
id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.supervision_assignments(id), title text not null check (length(btrim(title)) between 1 and 200), duration_seconds integer not null check (duration_seconds between 1 and 86400), status text not null default 'draft' check (status in ('draft','submitted')), object_path text generated always as (assignment_id::text || '/' || id::text || '.mp4') stored unique, created_at timestamptz not null default now()
```

## video_comments

```sql
id uuid primary key default gen_random_uuid(), video_id uuid not null references public.teaching_videos(id), author_id uuid not null default auth.uid() references public.profiles(id), at_seconds integer not null check (at_seconds>=0), body text not null check (length(btrim(body)) between 1 and 10000), created_at timestamptz not null default now()
```

## assessment_criteria

```sql
id uuid primary key default gen_random_uuid(), rubric_version text not null check (length(btrim(rubric_version)) between 1 and 80), code text not null, label text not null, description text not null default '', unique(rubric_version,code), unique(id,rubric_version), created_at timestamptz not null default now()
```

## assessments

```sql
id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.supervision_assignments(id), assessor_id uuid not null default auth.uid() references public.profiles(id), rubric_version text not null, status text not null default 'draft' check (status in ('draft','published')), feedback text not null default '' check (length(feedback)<=10000), created_at timestamptz not null default now(), unique(id,rubric_version)
```

## assessment_scores

```sql
id uuid primary key default gen_random_uuid(), assessment_id uuid not null, criterion_id uuid not null, rubric_version text not null, score smallint not null check (score between 1 and 5), comment text not null default '' check (length(comment)<=10000), created_at timestamptz not null default now(), foreign key(assessment_id,rubric_version) references public.assessments(id,rubric_version), foreign key(criterion_id,rubric_version) references public.assessment_criteria(id,rubric_version), unique(assessment_id,criterion_id)
```

## reflections

```sql
id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.supervision_assignments(id), body text not null check (length(btrim(body)) between 1 and 20000), status text not null default 'draft' check (status in ('draft','submitted')), created_at timestamptz not null default now()
```

## development_plans

```sql
id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.supervision_assignments(id), goal text not null check (length(btrim(goal)) between 1 and 10000), target_date date, status text not null default 'planned' check (status in ('planned','in_progress','completed')), created_at timestamptz not null default now()
```

## messages

```sql
id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.supervision_assignments(id), sender_id uuid not null default auth.uid() references public.profiles(id), body text not null check (length(btrim(body)) between 1 and 10000), created_at timestamptz not null default now()
```

## notifications

```sql
id uuid primary key default gen_random_uuid(), recipient_id uuid not null references public.profiles(id), assignment_id uuid references public.supervision_assignments(id), title text not null check (length(btrim(title)) between 1 and 200), read_at timestamptz, created_at timestamptz not null default now()
```

## audit_logs

```sql
id uuid primary key default gen_random_uuid(), actor_id uuid, entity_table text not null, entity_id uuid not null, action text not null check (action in ('INSERT','UPDATE','DELETE')), created_at timestamptz not null default now()
```
