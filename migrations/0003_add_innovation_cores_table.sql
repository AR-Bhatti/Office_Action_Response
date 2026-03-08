-- Persist Innovation Cores table (Generate with AI on Commercial value & applications)
ALTER TABLE "office_response_projects" ADD COLUMN IF NOT EXISTS "innovation_cores_table" jsonb;
