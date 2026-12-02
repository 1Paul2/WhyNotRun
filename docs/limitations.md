# Known limitations

whynotrun tries hard to never show a false problem. When it cannot be sure, it says so
(an `ℹ` line) instead of guessing. This page lists what it does **not** check yet, and what
works differently on each operating system.

## What works on each system

| Check | Windows | macOS | Linux |
|---|:-:|:-:|:-:|
| Node.js version (`.nvmrc`, `.node-version`, `engines.node`) | ✔ | ✔ | ✔ |
| Git installed, repository, name and email | ✔ | ✔ | ✔ |
| Package manager (npm, pnpm, yarn, bun) | ✔ | ✔ | ✔ |
| Dependencies installed | ✔ | ✔ | ✔ |
| Lockfiles (mixed or out of date) | ✔ | ✔ | ✔ |
| Environment variables (`.env`) | ✔ | ✔ | ✔ |
| Port in use | ✔ | ✔ | ✔ |
| Name and PID of the program using the port | ✔ | — | — |
| Docker installed and running | ✔ | ✔ | ✔ |

On macOS and Linux, when a port is in use, whynotrun suggests `lsof -i :PORT` and `kill <PID>`
so you can find the program yourself. Some minimal Linux installations do not include `lsof`.

## Limitations by check

### Node.js
- Names like `lts/*` or `node` in `.nvmrc` are not versions, so they are not compared.
- The suggested commands (`nvm install 22`) work with nvm for macOS/Linux and with
  nvm-windows 2. With the older nvm-windows 1 you may need a full version, like `nvm install 22.12.0`.
- `nvm use` without a version does not read `.nvmrc` on Windows, so the commands always include it.

### Git
- The Windows error *"detected dubious ownership"* (common in OneDrive folders or external drives)
  is not recognized yet, because Git translates that message. It shows up as
  "Couldn't read your Git settings".

### Package manager
- The version is checked from your home folder, never from the project folder, because yarn can be
  configured to run a file from the project. With Corepack, this may show your global version
  instead of the one the project pins, and give an extra warning.
- Corepack is never allowed to download anything during the check.

### Dependencies and lockfiles
- In monorepos (workspaces), dependencies are often installed in the root folder. Checking a
  sub-project may report "not installed" when they are actually in the root.
- "Out of date" compares contents for npm. For pnpm and yarn it compares file dates, with a
  one-minute margin. bun does not leave a marker file, so it is not checked.

### Environment variables
- Only **names** are read, never values. The only exception is `PORT`, and only when it is a
  valid port number.
- `.gitignore` rules are simplified: only the root `.gitignore` is read (no sub-folders and no
  global Git settings).
- The code search finds `process.env.NAME` and `import.meta.env.NAME`. It does not find dynamic
  access like `process.env[name]`. It skips `node_modules`, build folders, tests, comments and
  quoted text, and reads at most 2000 files of up to 500 KB each.
- A variable with a default value (`|| 3000`, `?? 'x'`, a ternary) or checked with
  `if (process.env.NAME)` anywhere in the project is treated as optional. A quote inside the text
  of a component (like `Don't`) can hide a usage on the same line.

### Links (`whynotrun <link>`)
- Only `https://` and SSH (`git@host:owner/project.git`) links are accepted.
- It never asks for a password, so **private repositories** cannot be downloaded from the link:
  clone them yourself and run whynotrun inside the folder.
- It downloads only the latest version of the default branch (`git clone --depth 1`). A link to
  another branch (`/tree/other-branch`) still downloads the default one. Git submodules are not
  downloaded.
- The download stops after 5 minutes.

### Ports
- whynotrun checks `PORT` from `.env` and the framework default (Vite 5173, Next.js 3000).
  It does not read a custom port from `vite.config` or from the code. Express has no default port.
- It checks `127.0.0.1` and `::1` (IPv4 and IPv6 on your computer).

### Docker
- Only checked when the project has a `Dockerfile` or a compose file.
- `docker info` can take a few seconds while Docker is starting. After 15 seconds it is treated as
  "not running".

## What whynotrun never does
- It never changes files or runs fixes: it only shows commands for you to copy.
- It never runs the project's scripts (`npm run`, `postinstall`, ...).
- It never sends anything about you or your projects over the network. The internet is used only
  to download a repository when you give it a link.
