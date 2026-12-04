// The guide's inert names and the live names they stand for: a lesson's
// starting files and a Reference solution keep `.claude/`, `.mcp.json`,
// `CLAUDE.md` and the rest under names Claude Code never loads, so the
// guide repository itself stays inert. Whatever lays them for a Learner
// (the host's lesson folders, the release's replay) restores them.
export const RESTORE: Readonly<Record<string, string>> = {
  "dot-claude": ".claude",
  "dot-mcp.json": ".mcp.json",
  "CLAUDE.example.md": "CLAUDE.md",
  "CLAUDE.local.example.md": "CLAUDE.local.md",
  "AGENTS.example.md": "AGENTS.md",
  "dot-claude-plugin": ".claude-plugin",
  "dot-env": ".env",
  "dot-env.example": ".env.example",
  "dot-gitignore": ".gitignore",
};
