# Proof

Checks that hold a claim of "every", "all" or "done" to what a command gives, whoever makes it. They were written after a session said every random number in a game was dealt from its seed when it had counted only one of its folders. They need Node and git, and nothing else.

## What it holds people to

1. **Count first.** An issue that claims all of something has an `Every:` line. It is counted over the whole project, not where the writer thought to look, and each folder with any left needs a line of work.
2. **A command decides.** A ticked line's commands are run and its count is taken as it is ticked. One that fails is refused. One with neither is marked as somebody's word.
3. **The check before the merge counts again** in the files themselves, whatever the list says.
4. **A reviewer searches first.** Give them the issue, the count and the change. Send them the author's account only when they have reported what their own search found.

The first three are code here. The fourth is how you brief the reviewer.

## Putting it in another project

1. Copy this folder in.
2. Write `proof.config.json` at the project's root:

   ```json
   {
     "source": ["src"],
     "commands": [
       { "starts": "npx vitest run", "flags": ["-t"], "prints": "Tests\\s.*\\b[1-9]\\d* passed" },
       { "starts": "npm run lint" }
     ]
   }
   ```

3. Run it from the root, where an issue is a Markdown file:

   ```
   node tools/proof/proof.mjs lint issue.md            before the work starts
   node tools/proof/proof.mjs count issue.md           how much is left, by folder
   node tools/proof/proof.mjs ticks issue.md list.md   when lines are ticked
   node tools/proof/proof.mjs close issue.md           in CI, before a merge that would close it
   ```

4. Prove it on something that has already gone wrong there: write the issue as it was and see the lint fail.

A project with its own issue tools imports `everyProblems`, `checkTicks` and `leftToClose` instead.

## The lines it reads

In the issue, on a line of its own:

```
Every: `Math\.random` in `src`, except `src/core/random.ts`, because a new game's seed is made there
Every: none, because a look can't be counted
```

The pattern is a regular expression and finds only what it says, comments included. "In" says where you expect it, and the tool tells you what it finds outside that; it can't close with any left there either. Use two `Every:` lines for two spellings. In the list, a ticked line with what shows it:

```
- [x] The gate shuts behind her (test)
  → run: `npx vitest run tests/gate.test.js`
```

## The settings

| Setting | What it is |
| --- | --- |
| `source` | Where the project's own code is. Every count covers all of it. |
| `folderDepth` | How deep a folder is counted by itself; 2 gives `src/npc`. |
| `sameFile` | Endings that mean one file, as `[".js", ".ts"]` while a project is converted. |
| `claims` | What makes a title or a "Done when" line a claim about all of something. |
| `needsRun` | What makes a ticked line need a command; by default `(test)` or `(command)`. |
| `notWork`, `notProse` | Headings and lines of an issue that aren't work. |
| `commands` | What may be run: `starts`, `alone` if nothing may follow it, the `flags` allowed, a pattern for other `args`, what it `prints` when it did something, what it prints when it `fails` for one that exits 0 all the same, and `minutes` before it is stopped. |
| `elsewhere` | Commands another check holds, with what holds them (`by`). They are named in the result and never counted as run, so make sure the other check really has to pass before a merge. |

Only a command in the config is run, never through a shell, with no flag that isn't listed and no path outside the project. An issue's text can come from anyone, so keep `commands` to ones that only look, and leave out one that only measures: it passes whatever the number is.

## What it can't catch

- A pattern too narrow for what was meant. Have the reviewer search by other spellings.
- A test that passes and proves the wrong thing.
- A claim that doesn't use a word like "every" or "all", or is made outside the title and "Done when".
- A poor reason after "because", or a line edited out of the issue before it closes. A person has to notice those.
- A list written by hand to look like a checked one, by somebody who may write to the project.
- A look, a sound or a feel.
