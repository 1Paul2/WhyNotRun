# Changelog

All notable changes to whynotrun are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.0] - 2026-12-01

Check a project you haven't downloaded yet: give whynotrun its link.

### Added

- `whynotrun <link>`: give it the link of a repository on GitHub, GitLab, Bitbucket or another Git
  server, and it downloads the project into the current folder (`git clone --depth 1`), checks it,
  and ends with **numbered steps to run it**: go into the folder, fix each problem in order, and
  start the app. Running it again with the same link checks the copy that is already there.
- Only `https://` and SSH links are accepted, links with a password or token are rejected, and Git
  never asks for a login. Download problems (Git missing, private or missing repository, no
  internet, a folder with the same name) are explained like any other problem.
- A folder can be given without `--path`: `whynotrun ./my-app`.
- `--json` includes `download` and `steps` when the project came from a link.

### Changed

- whynotrun now uses the network in one case: to download a repository when you give it a link.
  Nothing about you or your projects is ever sent.

### Fixed

- "The code uses variables that are not in any .env file" no longer counts names written inside quoted
  text (for example, a script that creates files for another project), or variables the code can live
  without: with a default value (`process.env.PORT || 3000`, `?? 'value'`), or checked before use
  (`if (process.env.X)`, `process.env.X ? a : b`).

## [0.1.0] - 2026-12-01

The first public version: a CLI that finds out why a Node.js project won't run and explains how to fix it.

### Added

#### Commands

- `whynotrun doctor`: checks a project and the computer, and explains every problem with *why it happens*
  and *how to fix it*. It is the default command, so `whynotrun` alone runs it. `--path` checks another folder.
- `whynotrun verify`: runs the same checks and shows what was fixed, what is new and what is still there
  since the last check.
- `whynotrun explain`: explains an error message from the terminal, given as text or through a pipe.
- `--json` output for CI and other tools, with exit code 1 when there are errors.
- Interactive mode: when there are problems, press Enter to check again. It turns itself off with
  `--json`, `--no-interactive`, in CI, or when there is no terminal.

#### Checks

- **Node.js**: the installed version against `.nvmrc`, `.node-version` and `engines.node`, with the
  `nvm` commands to install the right one.
- **Git**: installed, the folder is a repository, and `user.name` and `user.email` are set.
- **Package manager**: npm, pnpm, yarn or bun, detected from `packageManager` or the lockfile;
  installed and in the expected main version. Suggests `corepack enable`.
- **Lockfiles**: lockfiles from different package managers, and dependencies installed before the
  latest lockfile change. With npm it compares contents, not dates.
- **Dependencies**: `node_modules` missing or incomplete, and a broken `package.json`.
- **Environment variables**: names in `.env.example` missing from `.env`, a `.env` that is not in
  `.gitignore`, and variables used in the code but defined nowhere.
- **Ports**: the port from `PORT` in `.env` and the framework's default port. On Windows it names the
  program using it and gives the exact `taskkill` command.
- **Docker**: when the project has Docker files, checks that Docker is installed and running.
- **How to start**: the `dev` or `start` script with the right command for the package manager, and
  where the app opens.
- Recognizes Next.js, React + Vite, Vite and Express projects.

#### Errors that `explain` recognizes

- `EADDRINUSE`, `ECONNREFUSED` (recognizing PostgreSQL, MySQL, MongoDB, Redis and SQL Server),
  `Cannot find module`, "command not found" in cmd, PowerShell, bash and zsh (English and Spanish),
  `ERR_REQUIRE_ESM`, `EACCES`, `ENOTFOUND`, Docker not running and `ERR_OSSL_EVP_UNSUPPORTED`.

#### Project

- Documentation in English and Spanish, a contributing guide, a code of conduct and a page with the
  [known limitations](docs/limitations.md).
- CI on Windows, Linux and macOS with Node.js 22 and 24.

### Security

- Read-only: never changes files, never runs fixes and never runs the project's scripts.
- Never reads or shows the values of environment variables, only their names (except a valid `PORT`).
  A test with fake secrets checks the text output, the JSON output and the saved history.
- Text from the project or pasted into `explain` is validated before being shown, so it cannot change
  the terminal or leak secrets.
- Package manager versions are checked from the home folder, because yarn can be configured to run a
  file from the project. Corepack is not allowed to download anything.

[Unreleased]: https://github.com/1Paul2/whynotrun/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/1Paul2/whynotrun/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/1Paul2/whynotrun/releases/tag/v0.1.0
