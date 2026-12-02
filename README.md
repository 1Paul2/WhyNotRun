<p align="center">
  <img src="docs/assets/logo.svg" width="96" alt="whynotrun logo">
</p>

<h1 align="center">whynotrun</h1>

<p align="center">
  <strong>Find out why your project won't run, and how to fix it.</strong><br>
  From a freshly cloned repository to a working environment.
</p>

<p align="center">
  <a href="https://github.com/1Paul2/whynotrun/actions/workflows/ci.yml"><img src="https://github.com/1Paul2/whynotrun/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="https://www.npmjs.com/package/whynotrun"><img src="https://img.shields.io/npm/v/whynotrun" alt="npm version"></a>
  <img src="https://img.shields.io/node/v/whynotrun" alt="Node.js version">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

<p align="center">
  <strong>English</strong> · <a href="README.es.md">Español</a>
</p>

---

You clone a project, run `npm run dev`, and get a wall of errors. Is it your Node.js version?
Missing dependencies? An empty `.env`? Something else using the port?

**whynotrun** checks your project and your computer, finds what is blocking it, and explains each
problem in plain words: **what** is wrong, **why** it happens, and the **exact command** to fix it.

```console
$ npx whynotrun

🩺 whynotrun: checking C:\Users\you\projects\my-app

✔ Node.js 24.19.0
✔ Git 2.54.0
✔ Git knows who you are (user.name and user.email)
✔ npm 11.17.0 (detected from package-lock.json)
✖ Dependencies are not installed
   Why:      node_modules doesn't exist, so the app can't find its libraries.
   Fix:      Install them with npm (detected from package-lock.json):
             npm install
⚠ .env is missing DATABASE_URL
   Found:    Missing: DATABASE_URL
   Why:      .env.example says the project needs these variables, but they are not in .env.
   Fix:      Add them to .env. Look at .env.example to see what each one should look like.
✔ Port 5173 is free (React + Vite's default port)
ℹ How to start the app
   Found:    This is a React + Vite project. It usually opens at http://localhost:5173
   Fix:      Run:
             npm run dev

1 error, 1 warning. Fix them and run: whynotrun verify
```

## Table of contents

- [Why whynotrun?](#why-whynotrun)
- [Features](#features)
- [Quick start](#quick-start)
- [Installation](#installation)
- [Usage](#usage)
  - [`doctor`: check a project](#doctor-check-a-project)
  - [From a link: download and check](#from-a-link-download-and-check)
  - [`verify`: see what you fixed](#verify-see-what-you-fixed)
  - [`explain`: understand an error](#explain-understand-an-error)
- [What it checks](#what-it-checks)
- [Using it in CI](#using-it-in-ci)
- [Privacy and security](#privacy-and-security)
- [Platform support](#platform-support)
- [FAQ](#faq)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

## Why whynotrun?

Setting up someone else's project is one of the most frustrating parts of programming, especially
when you are starting out or joining a new team. The errors are cryptic, and the answer is usually
something small: the wrong Node.js version, a forgotten `npm install`, a missing variable in `.env`.

Other tools exist, but they usually only print `Error: X`, work for one framework, or forget about
Windows. whynotrun is different:

- **Human explanations.** Every problem comes with *why it happens* and *how to fix it*, never just an error code.
- **Made for beginners**, and for teams that onboard new people.
- **Windows is a first-class citizen.** Commands for PowerShell, `winget`, `nvm-windows`, `netstat` and `taskkill`, and messages from a Spanish Windows are understood too.
- **Safe by design.** It only reads. It never changes your files, runs your scripts, or shows your secrets.
- **Closes the loop.** After fixing, `whynotrun verify` tells you what is fixed and what is left.

## Features

- 🩺 **One command** checks Node.js, Git, your package manager, dependencies, lockfiles, `.env`, ports and Docker.
- 🔗 **Give it a link**: it downloads the repository, checks it and lists the steps to run it, in order.
- 🧭 **Copyable commands** for every problem, adapted to Windows, macOS or Linux.
- 🔎 **`explain`**: paste an error from the terminal and get it in plain words.
- ✅ **`verify`**: check again and see what you fixed since last time.
- ⏎ **Interactive**: press Enter to check again after fixing.
- 🤖 **`--json` output** and exit codes for CI.
- 🔒 **Never prints secrets**: only the *names* of environment variables, never their values.

## Quick start

Inside the folder of the project that won't run:

```bash
npx whynotrun
```

Or give it the link of a project you haven't downloaded yet:

```bash
npx whynotrun https://github.com/owner/project
```

That's it. No installation, no configuration.

## Installation

You need **Node.js 22.12 or newer** to run whynotrun itself. Check your version with `node --version`.

| How | Command | When to use it |
|---|---|---|
| Without installing | `npx whynotrun` | To try it, or to use it once in a while |
| Globally | `npm install -g whynotrun` | To have the `whynotrun` command everywhere |
| In a project | `npm install -D whynotrun` | To share it with your team (`npx whynotrun` uses this copy) |

## Usage

```text
whynotrun [command] [link-or-folder] [options]
```

| Command | What it does |
|---|---|
| `doctor` | Checks the project and your environment. **Default command**: `whynotrun` alone runs it. |
| `verify` | Same as `doctor`, plus what changed since the last check. |
| `explain` | Explains an error message from the terminal. |

Global options: `-h, --help` and `-V, --version`.

### `doctor`: check a project

```bash
whynotrun                                   # check the current folder
whynotrun ./my-app                          # check another folder
whynotrun https://github.com/owner/project  # download a project and check it
whynotrun doctor --json                     # output for CI and other tools
```

| Option | Description |
|---|---|
| `-p, --path <dir>` | Folder of the project to check. Default: the current folder. With a link: the folder to download it into. |
| `--json` | Print the result as JSON. |
| `--no-interactive` | Don't offer to check again with Enter (for scripts). |

Each result has an icon:

| Icon | Meaning |
|:-:|---|
| ✖ | **Error**: the project will not run until you fix it. |
| ⚠ | **Warning**: it may cause problems; worth fixing. |
| ℹ | **Info**: useful to know, not a problem. |
| ✔ | **OK**: this check passed. |

When there are problems and you are using a terminal, whynotrun offers to check again:

```text
Press Enter to check again after fixing, or Ctrl+C to exit.
```

### From a link: download and check

Give `whynotrun` the link of a repository on GitHub, GitLab, Bitbucket or another Git server.
It downloads the project into the current folder (like `git clone`), checks it, and ends with the
steps to run it, in order:

```console
$ npx whynotrun https://github.com/owner/my-app

📥 Downloading owner/my-app into C:\Users\you\projects\my-app ...
✔ Downloaded.

🩺 whynotrun: checking C:\Users\you\projects\my-app

✔ Node.js 24.19.0
...
✖ Dependencies are not installed
...

▶ To run this project:
  1. Go into the project folder
     cd my-app
  2. Dependencies are not installed
     npm install
  3. .env file is missing
     copy .env.example .env
  4. Start the app
     npm run dev
     This is a React + Vite project. It usually opens at http://localhost:5173

1 error, 1 warning. Fix them and run: whynotrun verify
```

- Links can be `https://github.com/owner/project`, a page inside it (`.../tree/main`), `github.com/owner/project` or SSH (`git@github.com:owner/project.git`).
- It downloads only the latest version (`git clone --depth 1`). Running it again with the same link checks the copy that is already there.
- It never asks for a password. For a **private** repository, download it yourself with `git clone` and run `whynotrun` inside it.
- If a folder with the same name already exists and is not that repository, whynotrun leaves it untouched.

### `verify`: see what you fixed

Runs the same checks as `doctor` and compares them with the last check of the same project:

```console
$ whynotrun verify
...
All good: 6 checks passed.

Since the last check (1/12/2026, 9:29:48):
  ✔ Fixed: Dependencies are not installed
  ✔ Fixed: .env file is missing
```

It accepts the same options as `doctor`.

### `explain`: understand an error

Paste the error between quotes, or send it through a pipe:

```bash
whynotrun explain "Error: listen EADDRINUSE: address already in use :::3000"
npm run dev 2>&1 | whynotrun explain
```

```console
$ whynotrun explain "Error: Cannot find module 'express'"

🔎 whynotrun: explaining your error

✖ A library is missing: express (MODULE_NOT_FOUND)
   Why:      The code uses a library that is not installed in node_modules.
   Fix:      Install the dependencies. If it still fails, the library may be missing from package.json:
             npm install
             npm install express
```

It recognizes:

| Error | What it means |
|---|---|
| `EADDRINUSE` | The port is already in use |
| `ECONNREFUSED` | Nothing answers on that port (it recognizes PostgreSQL, MySQL, MongoDB, Redis and SQL Server) |
| `Cannot find module` | A missing library, or a project file with a wrong name or path |
| `is not recognized as an internal or external command`, `command not found` | The terminal cannot find a command (cmd, PowerShell, bash and zsh, in English and Spanish) |
| `ERR_REQUIRE_ESM` | A library only works with `import`, not `require()` |
| `EACCES` | Permission denied |
| `ENOTFOUND` | The server name could not be found |
| `Cannot connect to the Docker daemon` | Docker is not running |
| `ERR_OSSL_EVP_UNSUPPORTED` | Old build tools with a new Node.js |

## What it checks

| Check | What it looks at | Example of what it suggests |
|---|---|---|
| **Node.js** | Your version against `.nvmrc`, `.node-version` and `engines.node` | `nvm install 22` + `nvm use 22` |
| **Git** | Installed, the folder is a repository, `user.name` and `user.email` are set | `winget install Git.Git`, `git config --global user.email "..."` |
| **Package manager** | npm, pnpm, yarn or bun, from `packageManager` or the lockfile; installed and in the right version | `corepack enable` |
| **Lockfiles** | Lockfiles from different package managers; dependencies older than the lockfile (for example after `git pull`) | `npm install` |
| **Dependencies** | `node_modules` exists and has every dependency; `package.json` is valid | `npm install` |
| **Environment variables** | `.env` against `.env.example` (names only), `.env` in `.gitignore`, variables used in the code but defined nowhere | `copy .env.example .env` |
| **Ports** | `PORT` in `.env` and the framework's default port (Vite 5173, Next.js 3000) | On Windows: `taskkill /PID 1234 /F`, with the name of the program |
| **Docker** | Only if there is a `Dockerfile` or compose file: installed and running | Open Docker Desktop |
| **How to start** | `dev` or `start` scripts, and where the app opens | `npm run dev` → `http://localhost:5173` |

It recognizes **Next.js**, **React + Vite**, **Vite** and **Express** projects.

## Using it in CI

`doctor` and `verify` exit with code **1 when there is at least one error** (warnings don't fail),
and **0** otherwise. With `--json`, the output is only JSON and the interactive prompt is off.
Example, shortened to one result:

```json
{
  "tool": "whynotrun",
  "version": "0.1.0",
  "path": "/home/runner/work/my-app/my-app",
  "ok": false,
  "summary": { "error": 1, "warning": 0, "info": 1, "ok": 5 },
  "diagnostics": [
    {
      "id": "dependencies.not-installed",
      "severity": "error",
      "title": "Dependencies are not installed",
      "explanation": "node_modules doesn't exist, so the app can't find its libraries.",
      "solution": "Install them with npm (detected from package-lock.json):",
      "commands": ["npm install"]
    }
  ]
}
```

Example step for GitHub Actions:

```yaml
- name: Check the development environment
  run: npx whynotrun doctor --json
```

`verify --json` also includes `previousCheck` and `changes` (`fixed`, `stillThere` and `newProblems`).
With a link, the JSON also includes `download` (`repository`, `folder`, `status`) and `steps`.

## Privacy and security

whynotrun treats the project it checks as **untrusted data**:

- **Read-only.** It never changes files and never runs fixes: it only shows commands for you to copy.
- **No secrets.** It reads only the **names** of environment variables, never their values. The one exception is `PORT`, and only when it is a valid port number. A test with fake secrets checks this on every change.
- **It never runs the project's code**: no `npm run`, no `postinstall`. It only asks questions like `node --version` or `git --version`, and runs package manager queries from your home folder, because yarn can be configured to run a file from the project.
- **No network, unless you give it a link.** Nothing about you or your projects is sent anywhere. The only time whynotrun uses the internet is when you give it a link, and only to download that repository with `git clone`. It accepts only `https://` and SSH links (other kinds of Git links can run programs), never asks for a password, and never runs anything from the downloaded project. Corepack is not allowed to download anything during the checks.
- **History.** `doctor` and `verify` remember the last result (only the id, severity and title of each result) in your cache folder, not in the project:
  - Windows: `%LOCALAPPDATA%\whynotrun`
  - macOS: `~/Library/Caches/whynotrun`
  - Linux: `~/.cache/whynotrun`

## Platform support

whynotrun is tested on **Windows, macOS and Linux**, with **Node.js 22 and 24**, on every change.

| | Windows | macOS | Linux |
|---|:-:|:-:|:-:|
| All checks | ✔ | ✔ | ✔ |
| Name and PID of the program using a port | ✔ | — | — |

See [known limitations](docs/limitations.md) for the details of each check.

## FAQ

<details>
<summary><strong>Does it change my files or install anything?</strong></summary>

No. whynotrun only reads. Every fix is a command that **you** decide to run.
</details>

<details>
<summary><strong>Can I check a private repository from its link?</strong></summary>

Not from the link: whynotrun never asks for passwords. Download it yourself with `git clone`
(Git will ask for your login), go into the folder and run `npx whynotrun`.
</details>

<details>
<summary><strong>What is the difference between an error and a warning?</strong></summary>

An **error** (✖) means the project will not run until you fix it, for example missing dependencies.
A **warning** (⚠) can cause problems but does not always stop the project, for example a `.env`
that is not in `.gitignore`. Only errors make the exit code 1.
</details>

<details>
<summary><strong>It reported a problem that isn't real. What do I do?</strong></summary>

That's a bug, and we want to know. Please [open an issue](https://github.com/1Paul2/whynotrun/issues/new/choose)
with the output of `whynotrun doctor --json` (it never includes your secrets).
</details>

<details>
<summary><strong>How do I turn off the colors?</strong></summary>

Set the `NO_COLOR` environment variable, or redirect the output to a file: colors turn off automatically.
</details>

<details>
<summary><strong>My Node.js is older than 22.12. Can I still use it?</strong></summary>

whynotrun itself needs Node.js 22.12 or newer. Install it with [nvm](https://github.com/nvm-sh/nvm)
(or [nvm-windows](https://github.com/coreybutler/nvm-windows)) and you can switch back to your
project's version afterwards.
</details>

<details>
<summary><strong>Does it work with Python, Java or Go projects?</strong></summary>

Not yet: version 0.1 is for Node.js projects. Other languages are on the [roadmap](#roadmap).
</details>

## Roadmap

- 🌐 A web page: paste a link and see what a project needs to run, without installing anything
- 🌎 Messages in Spanish (`--lang es`)
- 🗂️ Monorepos and workspaces
- 🐍 Python, Java, Go and Rust projects
- 🗄️ Database connection checks
- 🧩 Plugins for custom checks
- 🧑‍💻 VS Code extension
- 🧭 A full interactive menu (navigate problems with the arrow keys, copy commands)

Ideas are welcome: [open an issue](https://github.com/1Paul2/whynotrun/issues).

## Contributing

Contributions of all sizes are welcome, from fixing a typo to adding a new check.
Read the [contributing guide](CONTRIBUTING.md) to set up the project and learn how to add a check,
and please follow our [code of conduct](CODE_OF_CONDUCT.md).

Good places to start are the issues labeled
[`good first issue`](https://github.com/1Paul2/whynotrun/labels/good%20first%20issue).

## License

[MIT](LICENSE) © Poll Garro Vargas

---

<p align="center">Made in Costa Rica 🇨🇷, for everyone who ever lost an afternoon to <code>npm run dev</code>.</p>
