-- A browser may start an assessment only from an approved rubric.
alter policy assessment_insert on public.assessments with check (
 assessor_id=auth.uid() and status='draft'
 and supervision_private.assignment_role(assignment_id,'supervisor',true)
 and exists (select 1 from public.approved_assessment_rubrics r where r.rubric_version=assessments.rubric_version)
 and exists (select 1 from public.assessment_criteria c where c.rubric_version=assessments.rubric_version)
);
