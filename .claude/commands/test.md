---
description: Walk a place with Jamie in the running game, trying what has merged there, fixing small things on the spot and filing bigger ones
argument-hint: "[a place | a walk issue number | notes; default: the walk with most lines to try]"
---

Test with Jamie: $ARGUMENTS.

What there is to try lives in walk issues (#1179): one open `🧪 testing` issue titled "Walk: <place>" for each place on `docs/farm-plan.md` ("Walk: the farmstead", "Walk: Hill Pasture"), or each area for an item that isn't placed ("Walk: the girls", "Walk: vehicles"), with a section headed "Try #<n>, merged in <PR link>" for each merged item. `/todo` adds them with `tools/walkIssue.mjs`.

- **A place** (`the farmstead`, `Hollow Wood`, `the girls`) works its walk (and its "(2)" if one filled up): read every section, then order all their lines along one route through the place so Jamie isn't sent back and forth, and work through it as below.
- **A number** works that walk issue the same way.
- **`notes`** takes Jamie's notes from playing (see "Play notes" below).
- **Nothing** takes the walk with the most lines left to try.

```
gh issue list --state open --label "🧪 testing" --json number,title,body --jq 'sort_by(.number) | .[] | "\(.number) \(.title) \([.body | scan("(?m)^\\s*- \\[ \\]")] | length) to try"'
```

Jamie plays; you guide, watch for what goes wrong and fix it. Other sessions are building features at the same time, so the same rules hold: never commit to main or switch branch in the main checkout. Don't build anything new here; ideas go to `/idea` or a line at the end.

1. **Say which it is**: the walk's number, title and link, as `/todo` does. Read it (`gh issue view <n> --comments`), and for each section the issue it tries and that issue's section in `docs/decisions/` (`grep -rn '#<n>' docs/decisions`).
2. **Set up the test worktree and dev server, every time, before the first checklist line.** Jamie tests against a worktree of current `origin/main` (so it has every merged change, with no `git pull` in his checkout), served on **port 5190**: `tools/worktree.sh start <n>` (the walk you're working; for `notes`, the walk they most match). It refuses (exit 1) if the walk already has a worktree, left by an earlier `/test` session while a fix PR waited (step 7): if that PR has merged, `tools/worktree.sh finish <n>` and start again; if it is still open, carry on in it from `tools/worktree.sh path <n>` (#1191). Then `npx vite --port 5190 --strictPort` from that path, run in the background. `--strictPort` makes it fail rather than drift to another port: if 5190 is taken, find what holds it (`lsof -i :5190`), and stop it only if it's a dev server from an earlier `/test` session, otherwise ask. Check it answers (`curl -sI localhost:5190`), then tell Jamie `localhost:5190` before anything else. Confirm the merges you're testing are in the worktree (`git -C <worktree> merge-base --is-ancestor <merge commit> HEAD`). The server keeps running for the whole session, fixes included (step 4), and is stopped when you finish (step 7).
3. **Go through the checklist one line at a time.** Before giving Jamie any console command or panel route, run it, whole, with `tools/consolePath.sh '<line>' ...` and give it only if it says `ok` (vehicle and girl paths it can't check: read `src/console/gameTree.js`); never write one from memory, from a usage string or copy it from an issue body, and fix a wrong one in the issue. If a line fails on something a test could have asserted (a prompt, a toast, a sound, a refusal), the fix includes the test that would have caught it, and say so. For each line, give Jamie the quickest way there (the panel button or console command in the issue), say what right looks like, and wait for what Jamie saw. Tick the line in the walk as it passes: read the body again just before (`gh issue view <n> --json body`), change only that line and write it straight back (`gh issue edit <n> --body-file`), as `/todo` sessions add sections to the same walk while you test.
4. **Something wrong and small** (a value, a pose, a line, a few lines of code, no question of what it should do): fix it in the step 2 worktree, run `npm test` there and have Jamie try the fix on the same server at `localhost:5190` (it hot-reloads) before it goes in. Keep each fix as its own commit with a message written for a player. Open the PR when Jamie wants the fixes in, or when the checklist is done: `🐛 bug` plus the area labels, the body saying "Found testing #<n>" (not "Closes"), then auto-merge and watch the checks as `/todo` steps 9 to 11 say. After that PR has merged, `tools/worktree.sh finish <n>` and start step 2 again from the new `origin/main` (same port) before testing or fixing anything else. Re-record any changed lines as `.claude/rules/voice-lines.md` says.
5. **Something wrong and bigger** (it needs design, a decision, or more than a short session): file it rather than fixing it: `gh issue create` with `🐛 bug` (or the right type) and the area labels, a body saying what Jamie did, what happened and what should have, and "Found testing #<n>". Its milestone is the map phase that built the place walked (the farmstead's, the Old Pit's: `1 · The new map` for every place it moved), which stays open until all its places' walks are done; an area walk's bug goes where `/idea` says. Ask Jamie whether it should be `🔜 next`.
6. **Close the walk as soon as every line is ticked**, without asking; the next item merged for that place opens a fresh one. Re-read the issue body (`gh issue view <n> --json body`) and check no `- [ ]` is left; a line that waits on another issue, or that Jamie skipped, is not ticked, so say so and leave the issue open. When none is left, `gh issue close <n> --comment "<that>"` straight away, with a comment: what passed, what was fixed (PR links; a PR still waiting to merge is fine, say so) and what was filed (issue links). If Jamie stops partway through, leave it open with a comment saying where you got to. Tell Jamie each time you close one.
7. **Tell Jamie** in a few lines: what passed, what was fixed and merged, what was filed. Then stop the dev server on 5190 and `tools/worktree.sh finish <n>` (unless a fix PR is still waiting to merge: finish after it has).

## Play notes

Jamie plays often, and notes what jars as he goes. `/test notes` with the notes pasted (or a file) turns them into work:

1. **Sort each note**, one line each, into: it matches a line of an open walk (tick or comment on it); an open issue already covers it (comment there with what Jamie saw); **small** (fix it here, as step 4); **bigger** (file it, as step 5); **drift** from the rules (`.claude/rules/controls.md`, `interface.md`, `looks.md`, `debug-panel.md`, `docs/glossary.md`, `docs/style.md`: file it as `🧩 cohesion`, or fix it if small); or **an idea** (to `/idea`). Where a note is unclear, ask.
2. **Show Jamie the sorted list** with what you'll do for each, as a numbered list, then carry on unless he changes any.
3. Work the small fixes as one PR ("Found in play" in the body), file the rest, and tell Jamie what was fixed, filed and commented, with links.

One walk or one set of notes per session.
