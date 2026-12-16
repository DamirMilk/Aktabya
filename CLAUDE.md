@AGENTS.md

## Claude Code

Skills (source in `ai/skills/`, copied to `.claude/skills/` by `npm run sync-ai`):

- `add-song` adds a released or upcoming song to an album and places its camera stop.
- `new-album` builds a new world: folder, atmosphere, scene from the kit, the way in and out.

AGENTS.md is the shared source for every AI tool. Put rules there, not here. Edit skills and settings in `ai/`, then run `npm run sync-ai`; `.claude/` is a copy.
