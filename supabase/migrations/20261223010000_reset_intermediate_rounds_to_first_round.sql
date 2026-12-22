-- Move all past applicants in Communication or Technical rounds back to 1st round (Resume Screening: 'AI Assessed' or 'Applied')
-- Preserves all existing application, resume, AI score/feedback, and historical round data intact.

UPDATE public.applications
SET status = CASE
        WHEN ai_score IS NOT NULL THEN 'AI Assessed'
        ELSE 'Applied'
    END,
    updated_at = now()
WHERE status IN (
    'Invited to Interview',
    'Interview Sent',
    'Communication Round',
    'Communication Round Completed',
    'Technical Round',
    'Technical Round Completed'
);
