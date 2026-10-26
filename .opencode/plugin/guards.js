/**
 * OpenCode guards plugin — enforces a few AGENTS.md "Do not touch" rules
 * mechanically. Defensive by design: any error here must never break the session.
 */

const PROTECTED = [
  /^\.env(\..*)?$/i, // never read or edit .env*
  /(^|[\\/])\.env(\..*)?$/i,
  /pnpm-lock\.yaml$/i, // lockfiles only change when asked
  /(^|[\\/])dist[\\/]/i, // generated files
];

function isProtected(path) {
  if (typeof path !== "string") return false;
  const normalized = path.replace(/\\/g, "/");
  return PROTECTED.some((re) => re.test(normalized));
}

export default function () {
  return {
    hooks: {
      // Block writes to protected files.
      "file.write": async (input, output) => {
        const path = input?.path ?? input?.filePath;
        if (isProtected(path)) {
          output?.();
          throw new Error(
            `Guard: refusing to write to protected file "${path}". AGENTS.md: never touch .env*, lockfiles or generated files.`
          );
        }
      },
      // Block destructive git operations (AGENTS.md Git rules).
      "tool.execute.before": async (input) => {
        if (input?.tool !== "bash") return;
        const command = String(input?.input?.command ?? "");
        if (/git\s+push\s+.*--force|git\s+push\s+-f\b/.test(command)) {
          throw new Error("Guard: force-push is forbidden by AGENTS.md.");
        }
        if (/git\s+(checkout|reset|clean)\b.*\bmain\b/.test(command) && /--hard|--force/.test(command)) {
          throw new Error("Guard: destructive git operation on main is forbidden by AGENTS.md.");
        }
      },
    },
  };
}
