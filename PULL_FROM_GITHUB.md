# Pulling from GitHub (Replit → Local)

You moved the project from Replit to GitHub. Everything lives on the **main** branch. Use these steps to get (or update) the code on your Mac.

---

## First time: get everything from GitHub

Your local folder is empty or has no commits. Get the full project from GitHub:

1. **Open Terminal** (or the terminal in Cursor).

2. **Go to the project folder:**
   ```bash
   cd /Users/arb/Desktop/Claim_Drafting
   ```

3. **Pull from GitHub:**
   ```bash
   git pull origin main --allow-unrelated-histories
   ```
   - `--allow-unrelated-histories` is needed when your local repo has no commits yet but GitHub already has commits (e.g. after moving from Replit).
   - If Git asks for credentials, sign in with your GitHub account (or use a Personal Access Token if you use 2FA).

4. **If you get merge conflicts**, choose to keep the remote version:
   ```bash
   git checkout --theirs .
   git add .
   git commit -m "Sync with GitHub (Replit content)"
   ```

5. **Confirm:** You should see all your project files in the folder.

---

## Later: normal pull (when you just want the latest)

After the first pull, updating is one command:

1. **Open Terminal** and go to the project:
   ```bash
   cd /Users/arb/Desktop/Claim_Drafting
   ```

2. **Pull the latest from main:**
   ```bash
   git pull origin main
   ```
   (Or simply: `git pull`)

---

## Asking Cursor to pull for you

You can say: **"Please pull from GitHub"** or **"Pull again."**

- Cursor will run `git pull` for you.
- If it fails with a **credentials** error (e.g. "could not read Username"), run the `git pull` command yourself in Terminal (steps above) so you can sign in.
- After you’ve pulled once successfully in Terminal, future pulls from Cursor might work if your Mac has stored your GitHub credentials.

---

## Remote and branch

- **Remote:** `origin` → `https://github.com/AR-Bhatti/Claim_Drafting.git`
- **Branch:** `main`

To check:
```bash
git remote -v
git branch
```
