# Builder Wrapped

Your year of building as a story and a collectible card, made from what's already on your computer: your git repos, your project files, and the logs your AI coding tools keep. Nothing is uploaded. There's no account and no server; you get a page that opens from disk.

## Make yours: paste one prompt

In Claude Code, Codex, GitHub Copilot, Cursor, Gemini CLI or any coding agent, paste:

```text
Clone https://github.com/ac14choudhary/Builder-wrapped-skill and follow skill/SKILL.md in it to make my Builder Wrapped.
```

Use an agent on your own computer (in a terminal, your editor or the desktop app), not a cloud session: your Wrapped is made from what's on your machine. The agent checks that first, then tells you its plan (what it reads, the one GitHub request, the year, how repo names show) and waits for your go: say go, or tell it what to change. It runs the scan, writes the story's words from your own commit messages (six lyrics, the tour's titles, the card's line) and opens the result, with those words listed for you to review or change. It's light on your plan: the agent works from a short brief, a few thousand tokens, not your raw data. In a cloud session it stops before reading anything and tells you how to run it on your computer.

## Or run it yourself

```bash
git clone https://github.com/ac14choudhary/Builder-wrapped-skill
```

```bash
node Builder-wrapped-skill/skill/bin/builder-wrapped.mjs
```

Node 18 or newer, nothing to install. Add `--github off` to stay fully offline, `--roots ~/code` to look only in some folders, `--year 2026` for a calendar year, and `--help` for the rest.

## Keep it as a skill

Claude Code: `ln -s "$PWD/Builder-wrapped-skill/skill" ~/.claude/skills/builder-wrapped`, then ask for your Builder Wrapped in any session. Inside this repo, Claude Code, Codex and Copilot find it on their own (`.claude/skills`, `.agents/skills`, `.github/skills`).

## What it reads

| Source | What's used | Never |
|---|---|---|
| Git repos under your home folder | commit dates, repo names, commit subjects, which file types changed, co-author lines | code, diffs, other people's emails |
| Project files | `package.json`, Xcode projects and manifests, to see where things run (web, iOS, Mac, Expo, extensions) | anything else in them |
| Claude Code, Codex, Cursor, Copilot, Gemini CLI | when you used them: timestamps, session counts, folder and model names | prompts, replies, file contents |
| GitHub, only if you say yes | your public contribution calendar, or exact counts after you sign in | your code; sign-in asks only for `read:user` |

The story has about 24 frames: your year's total against the years before, the month it took off, where your work runs, your flagship and new repos, lines from your own commits, the dates of your tour, your busiest day, longest streak and late nights, the hour you ship, your languages, the agents and AI tools you built with, and your builder type. It ends on a card: eight roles (Shapeshifter, Sparkplug, Captain, Architect, Perfectionist, Maestro, Headliner, Tag Team) in four rhythms (Weekender, Night Owl, Early Bird, Metronome), with Kit the fox on the front and your stats on the back.

## Accessibility

The story works with a keyboard (Space or Enter starts, arrows move between frames, Space or the pause button stops the timer), with a screen reader (each frame is announced, and numbers and charts are read as text), and with reduced motion. Long names and accented letters fit, and story text is checked against WCAG AA contrast on every frame.

## Limits

- It needs your own computer. Cloud sessions (Claude Code on the web, Codex cloud, Cursor's cloud agents, Copilot's coding agent, Codespaces) have none of your repos or AI history, so it stops there and says how to run it locally. If your work really lives on that machine, `--anywhere` scans it anyway.
- It sees one computer. Repos you never cloned here are missing, unless you sign in to GitHub (the scan lists them so you can clone them and run again).
- AI tools keep only so much history. Claude Code deletes sessions after 30 days unless you raise `cleanupPeriodDays` in `~/.claude/settings.json`; the scan tells you when that applies.
- Cloud agents (Cursor's background agents, Codex cloud, Copilot's coding agent) leave no local logs; their commits still count.

## Licence

The code is MIT ([LICENSE](LICENSE)). The fonts the page embeds are under the SIL Open Font License ([skill/viewer/FONTS.md](skill/viewer/FONTS.md)). Kit the fox, the art in `skill/viewer/art/`, isn't covered by the MIT licence: it's © 2026 Ayush Choudhary, all rights reserved, except that you may use it the way the tool does, in your own Builder Wrapped and the card images you save and share.
