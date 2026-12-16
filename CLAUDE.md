@AGENTS.md

## Claude Code

Skills (source in `ai/skills/`, copied to `.claude/skills/` by `npm run sync-ai`):

- `add-song` adds a released or upcoming song to an album and places its camera stop.
- `new-album` builds a new world: folder, atmosphere, scene from the kit, the way in and out.
- `meshy-model` decides between code and Meshy for a 3D object, and generates and imports it at the best quality within the performance budget.

AGENTS.md is the shared source for every AI tool. Put rules there, not here. Edit skills and settings in `ai/`, then run `npm run sync-ai`; `.claude/` is a copy.
