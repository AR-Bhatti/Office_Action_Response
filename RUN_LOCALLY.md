# Run the app locally

## 1. Give the app access to your Gemini and OpenAI keys

Keys are read from a **`.env`** file in the project root. That file is gitignored, so your keys are never committed.

**Do this once:**

1. Copy the example env file:
   ```bash
   cp .env.example .env
   ```

2. Open **`.env`** and set:

   - **OpenAI** (required for analysis and claim generation):
     - `OPENAI_API_KEY=sk-...`  
       or Replit-style:  
       `AI_INTEGRATIONS_OPENAI_API_KEY` and `AI_INTEGRATIONS_OPENAI_BASE_URL`

   - **Gemini** (optional; used when you pick Gemini in the app):
     - `GOOGLE_API_KEY=...`  
       or Replit-style:  
       `AI_INTEGRATIONS_GEMINI_API_KEY` and `AI_INTEGRATIONS_GEMINI_BASE_URL`

   - **Database** (required):  
     `DATABASE_URL=postgresql://user:password@localhost:5432/claim_drafting`  
     Use your own PostgreSQL URL (local or cloud, e.g. [Neon](https://neon.tech) free tier).

3. Save `.env`. The server will load it when you run the app (e.g. via `npm run dev`).

**Security:** Do not paste API keys into chat or commit `.env`. Only store them in `.env` on your machine.

---

## 2. Install dependencies and run the app

In your terminal (Cursor’s terminal or Terminal.app), from the project folder:

```bash
cd /Users/arb/Desktop/Claim_Drafting
npm install
npm run dev
```

The app will:

- Serve the API and frontend on **http://localhost:5000**
- Use Vite in dev mode (hot reload)

Open **http://localhost:5000** in your browser to see the web page.

---

## 3. Database (first time)

If the database is empty, the app will seed example data on startup. To push schema changes after editing `shared/schema.ts` (e.g. to add `decomposition_text`, `elements_classification_table`, `abstraction_ladder_output`, or `context_chassis_output`):

```bash
npm run db:push
```

If you see problem and invention description on the Analysis page but not **Core concepts decomposition**, run `npm run db:push` and restart the server.

---

---

## Troubleshooting: "zsh: command not found: npm"

Node/npm isn’t on your PATH. Try these in order:

### Option A: You use nvm (Node Version Manager)

If you’ve used nvm before, load it in this shell, then run npm:

```bash
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
npm install
npm run dev
```

To make nvm load automatically in new terminals, add this to your `~/.zshrc` (then run `source ~/.zshrc` or open a new terminal):

```bash
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
```

### Option B: Install Node (if it’s not installed)

**Using Homebrew (recommended on Mac):**

```bash
brew install node
```

Then:

```bash
cd /Users/arb/Desktop/Claim_Drafting
npm install
npm run dev
```

**Or install nvm, then Node:**

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
```

Close and reopen your terminal (or run `source ~/.zshrc`), then:

```bash
nvm install --lts
cd /Users/arb/Desktop/Claim_Drafting
npm install
npm run dev
```

---

## Summary

| Step | What to do |
|------|------------|
| Keys | Copy `.env.example` → `.env`, add your OpenAI and (optional) Gemini keys and `DATABASE_URL`. |
| Run | `npm install` then `npm run dev`. |
| Open | Go to **http://localhost:5000** in your browser. |
