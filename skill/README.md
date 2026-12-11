# Builder Wrapped

Your year of building as a short story and a card to keep. It's made on your own computer from what's already there: your git history, your project files and the logs your AI coding tools keep. The script uploads nothing: your coding agent reads a short summary (repo names, commit subjects and counts) to write the words. There's no account and no server; you get a page that opens from disk.

![Four frames of a Builder Wrapped: press and hold to start, the hours you build, the AI tools you used, and your card](skill/media/story.jpg)

<sub>Shown with example data.</sub>

## What you'll see

- **Your year as a story** of about two dozen frames: your year in numbers, the projects that carried it, when you build, the languages and AI tools you build with, a close look at your agents' last 30 days, and the kind of builder it all adds up to.
- **A card** for your builder type: its halftone illustration on the front, which turns to show a woven ring of your year, and your stats on the back.
- **Images to share.** Save or share the card's front or its back, each a 4:5 picture with the link to make your own.

It fills the browser window on a laptop and plays as a vertical story on a phone, and the button at the top right switches between vertical, square and wide. It works with a keyboard, a screen reader and reduced motion.

![One frame in the wide view: a year's commits against the years before](skill/media/full-screen.jpg)

## Make yours

In Claude Code, Codex, GitHub Copilot, Cursor, Gemini CLI or any coding agent on your own computer, paste:

```text
Clone https://github.com/ac14choudhary/Builder-wrapped-skill and follow skill/SKILL.md in it to make my Builder Wrapped.
```

1. **Review the plan.** Before it reads anything, the agent tells you what it will read, the year it covers and how repo names will show, then waits for your go. Say go, or tell it what to change.
2. **It scans.** One local script reads metadata only (see below). The agent then writes a few lines for your story from your own commit messages.
3. **Review the result.** Your Wrapped opens in the browser. The agent lists the lines it wrote and the repo names that show, so you can change words or hide names before you share anything.

The agent works from a short brief of a few thousand tokens, not your raw data, so it's light on your plan. Use it on your own computer, not in a cloud session: in a cloud session it stops before reading anything and tells you how to run it locally.

### Or run it yourself

```bash
git clone https://github.com/ac14choudhary/Builder-wrapped-skill
```

```bash
node Builder-wrapped-skill/skill/bin/builder-wrapped.mjs
```

You need Node 18 or newer, and there's nothing to install. Add `--github off` to stay fully offline, `--roots ~/code` to look only in some folders, `--year 2026` for a calendar year, `--exclude a-repo` to leave a repo out, and `--help` for the rest.

To keep it as a Claude Code skill, run `ln -s "$PWD/Builder-wrapped-skill/skill" ~/.claude/skills/builder-wrapped`, then ask for your Builder Wrapped in any session.

## What it reads

| Source | What's used | Never |
|---|---|---|
| Git repos under your home folder | commit dates, repo names, commit subjects, which file types changed, co-author lines | code, diffs, other people's emails |
| Project files | `package.json`, Xcode projects and manifests, to see where things run (web, iOS, Mac, Expo, extensions) | anything else in them |
| Claude Code, Codex, Cursor, Copilot, Gemini CLI | when you used them: timestamps, session counts, folder and model names; for the last 30 days, the names of the tools they called and their token counts | prompts, replies, commands, file contents |
| GitHub, after your go | your contribution calendar and public pull requests, reviews and issues, or exact counts if you're signed in to the GitHub CLI; if this computer doesn't name your account, whose account a few of your pushed commits are under | your code; a sign-in asks only for `read:user` |

## Good to know

- It sees one computer. Repos you never cloned here are missing unless you sign in to GitHub; the scan lists them so you can clone them and run again.
- Your GitHub account comes from your own details: the GitHub CLI, Git Credential Manager (2.2 or later), the username git uses for github.com, the noreply address on your commits, then GitHub's record of whose account your pushed commits are under, and last the owner of the repos you push to, if that account carries your git name. You're asked for your username only when none of that names you. A repo you cloned from someone else never makes their account yours.
- AI tools keep only so much history. Claude Code deletes sessions after 30 days unless you raise `cleanupPeriodDays` in `~/.claude/settings.json`, and the scan tells you when that applies.
- The Last 30 days chapter (what your agents did, the models they ran on, the tokens they read) covers the same 30 days for every agent, because that's as far back as Claude Code keeps its detailed logs by default.
- Cloud agents (Cursor's background agents, Codex cloud, Copilot's coding agent) keep most of their logs on their own servers. What they leave on your computer still counts, and so do their commits.
- The story has quiet sound: a soft bed under it, and sounds that move as its pictures do. The page makes them itself, so there's nothing to download. Sound starts with your first press; the speaker button or M turns it off, and it stays off next time.

## Licence

The code is MIT ([LICENSE](LICENSE)). The fonts the page embeds are under the SIL Open Font License ([skill/viewer/FONTS.md](skill/viewer/FONTS.md)). The card art in `skill/viewer/art/`, the archetypes' halftone illustrations, isn't covered by the MIT licence: it's © 2026 Ayush Choudhary, all rights reserved, except that you may use it the way the tool does, in your own Builder Wrapped and the images you save and share.
