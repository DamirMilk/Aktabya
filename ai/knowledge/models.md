# 3D models

How objects get into the worlds. The decision between code and Meshy, and how to generate cheaply, is in the `meshy-model` skill (`ai/skills/meshy-model/SKILL.md`).

## Pipeline

- Raw downloads go in `assets-src/` (git-ignored).
- `npm run optimize-model -- <source.glb> <name> --tris <n> [--texture-size 1024] [--no-textures]` (`scripts/optimize-model.mjs`, gltf-transform + meshoptimizer + sharp): dedup, weld, simplify only if over the triangle budget (with a warning for textured models, whose textures can smear when simplified after texturing), textures as webp at most 2048 px by default, meshopt compression. Writes `public/models/<name>.glb` and fails above the budget or 4 MB. A 100,000-triangle test model with a 2K texture (15 MB) came out at 3,000 triangles and 1.3 MB with a 2048 px texture, 156 KB at 1024 px, 13 KB without.
- Quality policy (Damir): newest Meshy model, textured, at 4K source textures; the triangle budget is reached at generation (`should_remesh` + `target_polycount`), not by simplifying afterwards. Details in the skill.
- Load only through `Model` / `ModelScatter` / `useModel` in `src/kit/Model.tsx`: they set the meshopt decoder, suspend on their own (the scene does not wait), and keep the model's own materials and textures unless `color` asks for one flat colour. `ModelScatter` makes one instanced mesh per part of the model, sharing that part's material.
- Models take fog and light like every other material (see `atmosphere.ts`).
- Meshy: remote MCP server `https://mcp.meshy.ai/mcp`, browser sign-in with Damir's Meshy account, paid plan with commercial licence. Configured for Claude Code in the project's `.mcp.json` (server `meshy`); the first use asks to approve the project server and to sign in.

## Ledger

Every model in `public/models/`. Before generating anything, look here for one to reuse or recolour.

| Name | Used at | Source and prompt | Meshy model, task id | Credits | Triangles | KB | Textures |
| --- | --- | --- | --- | --- | --- | --- | --- |
