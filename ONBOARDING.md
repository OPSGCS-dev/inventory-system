# Setting up to work on the GCS inventory system with Claude

This gets a new person (or computer) to the same setup the system's owner uses: the project on their own computer,
Claude reading the project's rules, and changes going to the **sandbox** copy of the site first.

You do **not** need to give Claude any file by hand. The project's instructions are in `CLAUDE.md` inside the repo,
and Claude reads it automatically when you open the folder.

## What you need before you start

| Item | Who provides it |
|---|---|
| A GitHub account that is a member of the `OPSGCS-dev` organization with **write** access to `inventory-system` | A GitHub owner of `OPSGCS-dev` |
| Your own Claude account with a seat that includes Claude Code | Your Claude organization's admin |
| The **sandbox** Supabase URL and key (never the live ones) | The system's owner, sent privately (not in chat or email threads others can see) |
| A Windows or Mac computer you can install programs on | You |

Do not share one Claude or GitHub login between people. Each person uses their own, so it is clear who changed what.

## Step by step (Windows)

1. **Install Git.** Download from <https://git-scm.com> and accept the defaults.
2. **Install Node.js.** Download the LTS version from <https://nodejs.org>.
3. **Install the Claude desktop app** and sign in with your own account.
4. **Get the project.** Open PowerShell and run:

   ```powershell
   cd $HOME\Documents
   git clone https://github.com/OPSGCS-dev/inventory-system.git
   cd inventory-system
   npm install
   ```

   The first `git clone` opens a browser window to sign in to GitHub. Use your own account.
5. **Create your settings file.** The file `.env` holds the database address and key. It is deliberately not in Git.

   ```powershell
   copy .env.example .env
   notepad .env
   ```

   Fill in the two lines with the **sandbox** values and save:

   ```
   VITE_SUPABASE_URL=<sandbox project URL>
   VITE_SUPABASE_KEY=<sandbox key>
   ```
6. **Switch to the sandbox branch.** All day-to-day work happens here:

   ```powershell
   git checkout sandbox
   ```
7. **Check it runs.**

   ```powershell
   npm run dev
   ```

   Open the address it prints (usually <http://localhost:5173>) and sign in with your sandbox login. Press Ctrl+C in
   PowerShell to stop it.
8. **Open it in Claude.** In the Claude desktop app, go to the **Code** tab and choose the `inventory-system` folder.
   A good first message:

   > Read CLAUDE.md, then summarize how this project works and the rules for pushing changes.

On a Mac the steps are the same; install Git and Node from the same sites (or Homebrew) and use Terminal instead of
PowerShell (`cd ~/Documents`, `cp .env.example .env`).

## How we work

- **Changes go to the `sandbox` branch.** Claude commits and pushes verified changes there. That deploys the separate
  sandbox site, which uses its own copy of the data, so it is safe to try things.
- **`main` is the live system.** Merge `sandbox` into `main` only when the system's owner says so. If you are not the
  owner, do not ask Claude to merge to `main`.
- **Database changes are SQL files** in the `supabase/` folder that a person runs by hand in the Supabase SQL editor,
  in the **sandbox** project first. Claude writes them but does not run them. Tell the owner which files are new
  before anything goes live.
- **Before Claude says it is done**, it should run `npx vite build` and `npx oxlint src -D no-undef` (this is in
  `CLAUDE.md`). Ask it to if it has not.
- Never put keys, passwords or the `.env` file in chat, in the repo or in a commit.

## What you will not have

- **The owner's past conversations and Claude's saved memory.** Those stay on the owner's computer. Everything that
  matters about the project is in `CLAUDE.md` and the code.
- **The ticket system.** It is a separate repo (`ticket-system`) and is only needed when working on the links between
  tickets and purchase orders. Clone it next to this folder if you need it.
- **The database test harness** `CLAUDE.md` mentions (it lives in the ticket-system repo). It is for testing SQL;
  ordinary screen changes do not need it.

## If something goes wrong

| Problem | Try |
|---|---|
| `git clone` says repository not found or access denied | Your GitHub account is not in `OPSGCS-dev`, or lacks access to `inventory-system`. Ask a GitHub owner. |
| `npm` or `git` is "not recognized" | Close and reopen PowerShell after installing, or restart the computer. |
| The page loads but shows a database or login error | Check `.env` has the sandbox URL and key with no spaces or quotes, then stop and restart `npm run dev` (it reads `.env` only at start). |
| `git push` is refused | You may not have write access, or someone else pushed first. Run `git pull` and try again. |
| Claude does not seem to know the project | Make sure you opened the `inventory-system` folder itself, not its parent. |

## Not installing anything?

Claude also offers **cloud sessions** at claude.ai/code that work from a browser against the GitHub repo. They need a
one-time setup by your Claude and GitHub admins (the GitHub connector turned on, and the Claude GitHub App approved for
this repo). They cannot see your `.env`, and may not push straight to `sandbox`, so the local setup above is the one
this project is written for.
