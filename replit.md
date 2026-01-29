# Patent Claim Drafter

AI-powered patent claim drafting wizard that guides users step by step through the process of creating professional patent claims.

## Latest Updates (Jan 29, 2026)

- Full document parsing implemented for PDFs, Word (.docx), and PowerPoint (.pptx)
- Zod validation added to API endpoints for data integrity
- Error handling improved to surface clear messages for unsupported files
- Seed data repair ensures consistent demo project steps on startup

## Overview

This application helps users draft independent patent claims by:
1. Uploading invention documents (PDFs, Word, PowerPoint)
2. AI-analyzing documents to extract invention summary, problem statement, and core concepts
3. (Optional) Prior art search and analysis matrix
4. Selecting which concepts to include in the claim
5. Generating and editing the final claim with AI assistance

## Tech Stack

- **Frontend**: React + TypeScript with Vite
- **Backend**: Express.js
- **Database**: PostgreSQL with Drizzle ORM
- **AI**: OpenAI GPT-5.2 via Replit AI Integrations
- **UI**: shadcn/ui components with Tailwind CSS

## Project Structure

```
client/
├── src/
│   ├── components/        # Reusable UI components
│   │   ├── claim-breadth-selector.tsx
│   │   ├── claim-editor.tsx
│   │   ├── concept-list.tsx
│   │   ├── editable-field.tsx
│   │   ├── file-upload.tsx
│   │   ├── prior-art-matrix.tsx
│   │   ├── theme-toggle.tsx
│   │   └── wizard-steps.tsx
│   ├── pages/
│   │   ├── home.tsx       # Project list page
│   │   └── wizard.tsx     # Main wizard page
│   └── App.tsx

server/
├── ai.ts                  # OpenAI integration functions
├── db.ts                  # Database connection
├── index.ts               # Express server entry
├── routes.ts              # API routes
├── seed.ts                # Database seeding
└── storage.ts             # Database operations

shared/
└── schema.ts              # Drizzle schemas and types
```

## Database Schema

- **projects**: Main project records with current step, settings
- **files**: Uploaded documents for each project
- **invention_analysis**: AI-generated summary and problem statement
- **concepts**: Core inventive concepts extracted/added
- **prior_art_references**: Patent and article references
- **prior_art_matrix**: Mapping of references to concepts (taught/not taught)
- **claim_drafts**: Generated claim text with versioning

## API Endpoints

### Projects
- `GET /api/projects` - List all projects
- `GET /api/projects/:id` - Get project with all related data
- `POST /api/projects` - Create new project
- `PATCH /api/projects/:id` - Update project
- `DELETE /api/projects/:id` - Delete project

### Files
- `POST /api/projects/:id/files` - Upload files (multipart/form-data)
- `PATCH /api/projects/:id/files/:fileId` - Update file selection
- `DELETE /api/projects/:id/files/:fileId` - Delete file

### Analysis
- `POST /api/projects/:id/analyze` - Run AI document analysis
- `PATCH /api/projects/:id/analysis` - Update analysis fields

### Concepts
- `POST /api/projects/:id/concepts` - Add concept
- `PATCH /api/projects/:id/concepts/:conceptId` - Update concept
- `DELETE /api/projects/:id/concepts/:conceptId` - Delete concept

### Prior Art
- `POST /api/projects/:id/prior-art/search` - AI prior art search
- `POST /api/projects/:id/prior-art` - Add reference manually
- `PATCH /api/projects/:id/prior-art/:refId` - Update reference
- `DELETE /api/projects/:id/prior-art/:refId` - Delete reference

### Claims
- `POST /api/projects/:id/generate-claim` - Generate AI claim
- `PATCH /api/projects/:id/claim` - Update claim text

## Wizard Steps

1. **Upload Documents**: Upload and select invention files
2. **Analysis Results**: Review/edit summary, problem, concepts; toggle prior art search
3. **Prior Art** (optional): View anticipation matrix, add references
4. **Select Concepts**: Choose concepts for claim, set breadth (broad/medium/narrow)
5. **Claim Draft**: View, edit, and regenerate the independent claim

## Environment Variables

Configured automatically by Replit AI Integrations:
- `AI_INTEGRATIONS_OPENAI_API_KEY`
- `AI_INTEGRATIONS_OPENAI_BASE_URL`
- `DATABASE_URL`

## Development

Run locally:
```bash
npm run dev
```

Push database changes:
```bash
npm run db:push
```
