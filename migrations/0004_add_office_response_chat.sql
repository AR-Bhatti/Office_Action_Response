-- Innovation Cores chat: multiple conversations per office response project
CREATE TABLE IF NOT EXISTS "office_response_conversations" (
  "id" serial PRIMARY KEY NOT NULL,
  "office_response_project_id" integer NOT NULL REFERENCES "office_response_projects"("id") ON DELETE CASCADE,
  "title" text DEFAULT 'New Chat' NOT NULL,
  "created_at" timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS "office_response_messages" (
  "id" serial PRIMARY KEY NOT NULL,
  "conversation_id" integer NOT NULL REFERENCES "office_response_conversations"("id") ON DELETE CASCADE,
  "role" text NOT NULL,
  "content" text NOT NULL,
  "created_at" timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL
);
