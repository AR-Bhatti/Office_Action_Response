-- Add office_action_extracted_text to office_action_responses (GPT 4.1 verbatim extraction result, saved once per document)
ALTER TABLE "office_action_responses" ADD COLUMN IF NOT EXISTS "office_action_extracted_text" text;
