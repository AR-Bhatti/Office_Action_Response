-- Add invention-context fields to office_response_projects (editable sections: Commercial Applications/Products, Core Invention Value)
ALTER TABLE "office_response_projects" ADD COLUMN IF NOT EXISTS "commercial_applications_products" text;
ALTER TABLE "office_response_projects" ADD COLUMN IF NOT EXISTS "core_invention_value" text;
ALTER TABLE "office_response_projects" ADD COLUMN IF NOT EXISTS "problem_statement" text;
