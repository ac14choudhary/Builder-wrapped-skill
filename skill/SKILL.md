---
name: builder-wrapped
description: Make someone's Builder Wrapped, a short story and a collectible card about their year of building, from what is already on their computer (git repos, project files, and the activity logs AI coding tools keep), read as metadata only and never uploaded. Use when someone asks for their Builder Wrapped, a year in review of what they built or shipped, a recap of their commits or of how they used Claude Code, Codex, Cursor or Copilot, or says "make my wrapped".
---

# Builder Wrapped

You turn a person's year of building into a story (about 24 tap-through frames) and a lenticular trading card, using one script in this folder. Everything runs and stays on their computer.

## What the scan reads, and what it never does

- **Reads:** git commit metadata in their repos (dates, repo names, commit subjects, which files changed, co-author lines), project config files (`package.json`, Xcode projects, manifests) to see where things run, and the activity logs that Claude Code, Codex, Cursor, GitHub Copilot and Gemini CLI keep (timestamps, session counts, folder and model names).
- **Never:** reads source code or diffs, copies a prompt or a reply, sends anything anywhere. The only network requests are to GitHub, and only if the person agrees: their public contribution calendar, or a sign-in they approve.
- **Writes:** `out/` in this folder: `wrapped.json` (the numbers and words), and `index.html` with its data file, a page that opens straight from disk.

## Steps

1. **Ask first, in one short message.** Say what the scan reads and never does (the list above, in a sentence or two), then ask two things and wait for the answer:
   - Where their code lives: their home folder (the default), or specific folders.
   - GitHub contributions (pull requests, reviews and commits made on GitHub, which local git can't see): from their **public calendar** (no sign-in, needs only their username; the scan finds it from their repos), by **signing in** (see below), or **skip** (the story then counts commits).
2. **Run the scan** from this folder (Node 18 or newer; no install step):
   `node bin/builder-wrapped.mjs --no-open --no-render --github public` (or `--github gh`, `--github device`, `--github off`; add `--roots ~/code,~/work` for specific folders, `--year 2026` for a calendar year, `--login <username>` if they told you).
   It takes under a minute. If your sandbox blocks the network, the GitHub step is skipped and the story counts commits; ask the person before re-running with network access.
3. **Curate the words** in `out/wrapped.json`. The numbers are computed; leave them alone. You may edit only these, in the same short style, never inventing facts that aren't in the file:
   - `story.lyrics`: six `[subject, meta]` pairs that read like the year's lyrics, spread across the months. Choose from `pool.lyrics` (the person's own commit subjects). Keep a subject's words; trimming a `feat:` prefix is fine. Skip anything with client names, secrets, people's names or unkind words.
   - `story.tour`: the third and fourth items of each date (a 2 to 4 word title, a short line). Keep the dates and times.
   - `card.flavor`: one line of at most 90 characters, in the voice of a trading card, about how they build.
4. **Check names before anything is shared.** List the repo names that appear (`story.flagship`, `story.top5`, `story.repoNames`, `story.firstNew`, `story.lastNew`, the lyrics' meta) and ask whether any are private or client work. If so, re-run the scan with `--hide-names` (it swaps them for Project A, B, C) and curate again, or edit those strings.
5. **Render and open:** `node bin/builder-wrapped.mjs render`. Tell them how to use it: tap the right side or press → to go on, the left side or ← to go back, hold to pause; the last frame has Save (the card as a PNG) and Share (copies a line of text).
6. **Report in a few lines:** their builder type, three headline numbers, where the files are, the scan's tips (for example raising Claude Code's `cleanupPeriodDays` so next year is complete), and any repos that are on GitHub but not on this computer (cloning them and running again adds them).

## Signing in to GitHub through the harness

Sign-in adds exact contribution counts for every year and the repos they didn't clone here. Never ask for a token or a password in chat, and never type one yourself.

- **GitHub CLI (`gh`)**, if installed: the person signs in themselves with `gh auth login` (in Claude Code they can type `! gh auth login` in the prompt). Then scan with `--github gh`. Check with `gh auth status`.
- **Device code**, if `config.json` has a `githubClientId`: run `node bin/builder-wrapped.mjs github-login`. It prints a short code and opens github.com/login/device; give the person the code, wait until they say they've approved it, then scan with `--github device`. The token stays in memory for that one run and is never written to disk. The permission asked for is `read:user` (public profile and contribution counts).
- **Neither:** use `--github public` (no sign-in) or `--github off`.

## Troubleshooting

- "No commits of yours found": their commits may use another email. Check `git config --global user.email`, or pass `--roots` with the folders they code in.
- Codex runs with the network off by default. The scan works offline; for GitHub, ask the person, then request network access for that one command.
- To change the words after rendering, edit `out/wrapped.json` and run `render` again. To start over, run the scan again.
