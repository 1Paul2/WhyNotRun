# Contributing to whynotrun

Thanks for wanting to help! whynotrun exists to make "it doesn't run on my machine" less painful,
especially for beginners, so every contribution counts: a bug report, a false positive, a clearer
message, a translation or a new check.

You can write issues and pull requests in **English or Spanish**.

- [Ways to contribute](#ways-to-contribute)
- [Ground rules](#ground-rules)
- [Development setup](#development-setup)
- [How the code is organized](#how-the-code-is-organized)
- [Adding a new check](#adding-a-new-check)
- [Adding an error to `explain`](#adding-an-error-to-explain)
- [Writing messages](#writing-messages)
- [Tests](#tests)
- [Commits and pull requests](#commits-and-pull-requests)

## Ways to contribute

- **Report a bug** or a **false positive** (a problem that whynotrun reports but isn't real). Include
  the output of `whynotrun doctor --json`: it never contains your secrets.
- **Suggest a check**: tell us about a problem that cost you time setting up a project.
- **Improve a message**: if an explanation confused you, it will confuse others.
- **Pick an issue** labeled [`good first issue`](https://github.com/1Paul2/whynotrun/labels/good%20first%20issue)
  or [`help wanted`](https://github.com/1Paul2/whynotrun/labels/help%20wanted).

For bigger changes, open an issue first so we can agree on the approach before you write code.

## Ground rules

These rules protect the people who use whynotrun. Pull requests that break them can't be merged:

1. **Read-only.** whynotrun never changes files and never runs fixes. It only shows commands to copy.
2. **No secrets.** Never read, keep or print the **value** of an environment variable, a token or a
   password. Only names. (The one exception is `PORT`, and only when it is a valid port number.)
3. **The project is untrusted data.** Never run its scripts (`npm run`, `postinstall`, ...). Validate
   anything from the project before showing it in the terminal, and never put it inside a command.
4. **Only query commands**, like `node --version` or `git config user.name`, through `runCommand`.
5. **Everything runs locally.** Nothing is sent over the network.
6. **No new dependencies** without discussing it in an issue first.

## Development setup

You need **Node.js 22.12 or newer** and **Git**.

```bash
git clone https://github.com/1Paul2/whynotrun.git
cd whynotrun
npm install
```

| Command | What it does |
|---|---|
| `npm run dev -- doctor --path ../some-project` | Runs the CLI from the TypeScript code, without building |
| `npm run build` | Compiles `src/` into `dist/` |
| `npm test` | Runs all the tests (Vitest) |
| `node dist/cli/index.js` | Runs the compiled CLI, like users get it |

The `--` after `npm run dev` passes the rest of the options to whynotrun instead of npm.

On Windows, everything works in PowerShell. Please also try paths with spaces when your change
involves files or folders.

## How the code is organized

```text
CLI → Scanner → Checks (detectors) → Engine → Report
```

```text
src/
├── cli/
│   ├── index.ts           # commands: doctor, verify, explain
│   └── interactive.ts     # "Press Enter to check again"
├── core/
│   ├── scanner.ts         # reads the project folder ONCE and builds the ProjectContext
│   ├── diagnostics.ts     # the engine: runs every check and counts the results
│   ├── report.ts          # turns the results into text (or JSON)
│   ├── history.ts         # remembers the last result for `verify`
│   └── ...                # helpers used by the scanner (frameworks, .env files, npm lockfile)
├── detectors/             # one file per check, plus index.ts with the list
├── explain/patterns.ts    # common terminal errors and their explanations
├── types/                 # Diagnostic, Detector and ProjectContext
└── utils/                 # running query commands, versions, ports, .gitignore rules
tests/
├── helpers/               # temporary projects, fake contexts and a fake runCommand
└── *.test.ts
```

The key ideas:

- The **scanner** is the only part that reads the project folder. It builds a `ProjectContext`, a
  "photo" of the project (`src/types/project-context.ts`).
- A **detector** (a check) receives that photo and returns a list of `Diagnostic`. It never prints
  anything.
- Every result has the same shape (`src/types/diagnostic.ts`): `severity`, `title`, and optionally
  `evidence` (Found), `explanation` (Why), `solution` (Fix) and `commands`.

## Adding a new check

As an example, imagine a check that warns when the project has no `README.md`.

### 1. Let the scanner collect what you need

If your check needs something from the project folder, add it to `ProjectContext` in
`src/types/project-context.ts`, fill it in `src/core/scanner.ts`, and add a default value to
`tests/helpers/context.ts`:

```ts
// src/types/project-context.ts
hasReadme: boolean; // there is a README.md in the root folder

// src/core/scanner.ts, inside scanProject()
hasReadme: has('README.md'),
```

### 2. Write the detector

Create `src/detectors/readme.ts`. If the check runs commands or depends on the operating system,
receive them as parameters (like `createGitDetector(run, platform)`), so tests can simulate any
situation.

```ts
import type { Detector, Diagnostic } from '../types/diagnostic.js';
import type { ProjectContext } from '../types/project-context.js';

export const readmeDetector: Detector = function readmeDetector(ctx: ProjectContext): Diagnostic[] {
  if (ctx.packageJsonStatus === 'missing' || ctx.hasReadme) {
    return [];
  }
  return [
    {
      id: 'readme.missing',
      severity: 'info',
      title: 'The project has no README.md',
      explanation: 'A README tells people what the project does and how to start it.',
      solution: 'Ask the team how to start the project, or check its page on GitHub.',
    },
  ];
};
```

Note the `.js` at the end of imports: Node runs the compiled files, where they are `.js`.

### 3. Register it

Add it to the list in `src/detectors/index.ts`. The order is the order of the report: tools first,
then the project, and "how to start" last.

### 4. Test it

Create `tests/readme.test.ts`. There are three helpers:

| Helper | Use it to |
|---|---|
| `createTempProject({ 'package.json': '{}' })` | Create a real temporary project folder (its path has a space on purpose) |
| `fakeContext({ hasReadme: false })` | Build a `ProjectContext` without touching the disk |
| `fakeRun({ 'git --version': ok('git version 2.54.0') })` | Simulate commands, like "Git is not installed" |

Test every result your check can give, including "says nothing".

## Adding an error to `explain`

Add an entry to `PATTERNS` in `src/explain/patterns.ts` with an `id`, a regular expression and an
`explain` function, and test it with a **real** error message in `tests/explain.test.ts`.

The pasted text can contain secrets. **Never repeat it**: only extract small pieces (a port, a module
name) and check their format with `safe(...)` before showing them.

## Writing messages

Messages are the heart of whynotrun. Write them for someone who is just starting:

- **Plain English, no jargon.** Not "not in the PATH", but "the terminal cannot find it".
- **Short.** One idea per sentence.
- **Explain why**, not only what. "node_modules doesn't exist, so the app can't find its libraries."
- **Give a command** when there is one, adapted to the operating system (`winget`, `brew`, `apt`;
  `del` or `rm`; `netstat` or `lsof`).
- **Choose the severity carefully:**
  - `error`: the project will not run until it is fixed (makes the exit code 1).
  - `warning`: it can cause problems.
  - `info`: useful to know, or "I couldn't check this".
  - `ok`: the check passed.
- **When you are not sure, say so** (`info`) instead of guessing. A false error is worse than no message.
- Never include values of environment variables, names or emails.

## Tests

Run `npm run build` and `npm test` before opening a pull request. The CI runs them on **Windows,
Linux and macOS** with **Node.js 22 and 24**.

Write tests that work on any computer:

- Don't depend on what is installed: use `fakeRun` instead of the real `git` or `npm`.
- Don't depend on the machine's Git settings (CI machines have no Git name or email).
- Compare real paths with `realpathSync` when a program runs inside a temporary folder (on macOS,
  `/var` is a shortcut to `/private/var`).
- Use `createTempProject` instead of folders inside the repository.

`tests/no-secrets.test.ts` checks that no secret ever appears in the output. It must always pass.

## Commits and pull requests

- Create a branch from `dev` for each change (`feat/...`, `fix/...`, `docs/...`), and open the pull
  request against **`dev`**.
- Use [Conventional Commits](https://www.conventionalcommits.org): `feat:`, `fix:`, `docs:`, `test:`,
  `refactor:`, `chore:` or `ci:`, followed by a short title.
- Explain in the commit message what was wrong before and what the change does.
- One logical change per commit.
- In the pull request, say what changes and how you tested it. The CI must pass before merging.

By contributing, you agree that your contribution is licensed under the [MIT License](LICENSE), and
you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
