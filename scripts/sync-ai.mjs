// npm run sync-ai
// The AI setup lives in ai/ (the source). Claude Code reads it from .claude/, so this copies it there.
// Run it after changing anything in ai/skills/ or ai/claude-settings.json. Never edit .claude/ by hand.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const from = join(root, 'ai');
const to = join(root, '.claude');

mkdirSync(join(to, 'skills'), { recursive: true });
for (const skill of readdirSync(join(from, 'skills'))) {
  const target = join(to, 'skills', skill);
  if (existsSync(target)) rmSync(target, { recursive: true });
  cpSync(join(from, 'skills', skill), target, { recursive: true });
  console.log(`skill  ${skill}`);
}
cpSync(join(from, 'claude-settings.json'), join(to, 'settings.json'));
console.log('settings.json');
