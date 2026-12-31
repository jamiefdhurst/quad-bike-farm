import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import wasm from 'vite-plugin-wasm';
import { faqTips } from './src/faq/faqContent.ts';

const root = fileURLToPath(new URL('.', import.meta.url));

// The commit history (date and subject), for the FAQ page's "Recently changed" (src/faq/changes.ts). Read when the dev server
// starts or the build runs; empty if there's no git.
function gitLog() {
  try {
    return execSync('git log -n 300 --date=short --pretty=format:%ad%x09%s', { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
}

// The same history with each commit's short hash, for the start screen's "New since last time" (src/start/sinceLast.ts): the build you
// last played is remembered by its newest hash.
function gitLogHashes() {
  try {
    return execSync('git log -n 300 --pretty=format:%h%x09%s', { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
}

// The start screen's tips, taken out of the FAQ here so the game's first page does not load the whole FAQ (1.3 MB) for them.
const FAQ_TIPS = faqTips();

// The play log on the dev server (#1786): each minute's note the game posts (core/playLogWatch.ts) is added to .scratch/play-log.jsonl, so a
// session can read what Jamie's play recorded (`node tools/playLog.mjs .scratch/play-log.jsonl`). Only the dev server has it; a build has no server.
function playLogFile() {
  const file = `${root}.scratch/play-log.jsonl`;
  return {
    name: 'play-log',
    configureServer(server) {
      // The commit the checkout is on now: the define's history is read once when the server starts, and a pull while it runs would have every
      // later note named after the old commit.
      server.middlewares.use('/__play-log/version', (req, res) => {
        let hash = '';
        try {
          hash = execSync('git rev-parse --short HEAD', { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
        } catch {
          // no git
        }
        res.setHeader('Content-Type', 'text/plain');
        res.end(hash ? `build ${hash}` : '');
      });
      server.middlewares.use('/__play-log', (req, res) => {
        if (req.method !== 'POST') return void (res.statusCode = 405, res.end());
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          const line = body.trim();
          try {
            if (!line.startsWith('[') || line.includes('\n') || !Array.isArray(JSON.parse(line))) throw new Error('not a note');
            mkdirSync(`${root}.scratch`, { recursive: true });
            appendFileSync(file, `${line}\n`);
            res.statusCode = 204;
          } catch {
            res.statusCode = 400;
          }
          res.end();
        });
      });
    },
  };
}

export default defineConfig({
  // Each checkout's own pre-bundled dependencies (#2097). The default is node_modules/.vite, and a worktree's node_modules is a link to the main
  // checkout's (tools/worktree.sh), so every dev server shared one and each bundled it again from its own root, under a page another was loading
  // (a 504 "Outdated Optimize Dep" that hung the smoke test's play part). Ignored by git; it goes with the worktree.
  cacheDir: `${root}.vite`,
  plugins: [wasm(), playLogFile()],
  define: {
    __GIT_LOG__: JSON.stringify(gitLog()),
    __GIT_LOG_HASHES__: JSON.stringify(gitLogHashes()),
    __FAQ_TIPS__: JSON.stringify(FAQ_TIPS),
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 3500,
    rollupOptions: {
      // Two pages: the game and the FAQ.
      input: { main: `${root}index.html`, faq: `${root}faq.html` },
    },
  },
  test: {
    include: ['tests/**/*.test.js'],
    environment: 'node',
    // Tests that build vehicle models took 3 to 5 s of the default 5 s on a busy Mac and timed out with nothing wrong (#770); the slowest set their own longer limit.
    testTimeout: 30000,
    // A file's setup builds the same models as its tests, and Vitest's own 10 s for it ran out on GitHub's slower machine (31 December 2026).
    hookTimeout: 60000,
  },
});
