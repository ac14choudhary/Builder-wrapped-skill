# Builder Wrapped

When someone asks for their Builder Wrapped (or a year in review of what they built), follow `skill/SKILL.md`. It runs one local script on the person's own computer and reads metadata only: it checks it isn't in a cloud session, then states its plan and waits for one go, as it says.

The code is in `skill/`: `scan/` reads git, project files, AI-tool logs and GitHub; `viewer/` is the story and card page (run `npm install && npm run build` there after changing `viewer/src`; `dist/` is committed).
