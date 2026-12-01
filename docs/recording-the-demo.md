# Recording the demo GIF

The README shows a short GIF of whynotrun in action. This guide explains how to record it again,
for example after the messages change. It takes about 10 minutes.

The goal is a GIF of **about 20 seconds** that tells one story: a freshly cloned project fails,
whynotrun says why, you fix it, and whynotrun confirms it.

## 1. Install the tools (Windows)

- **Windows Terminal** (it comes with Windows 11).
- **ScreenToGif**, a free screen recorder that exports GIFs:

  ```powershell
  winget install NickeManarin.ScreenToGif
  ```

## 2. Prepare the terminal

So the GIF is easy to read:

- Use a dark theme and a font size of **14 to 16**.
- Make the window about **100 columns by 30 rows**, so the whole report fits without scrolling.
- Close notifications and other windows.
- Make the prompt short. In PowerShell: `function prompt { "> " }` (only for that window).

## 3. Create the demo project

From the whynotrun folder, build the tool and create a "broken" demo project:

```powershell
npm run build
node scripts/create-demo-project.mjs
cd $env:TEMP\whynotrun-demo
```

The demo project is a React + Vite app without `node_modules` and without `.env`.
Also clear the history, so `verify` starts from zero:

```powershell
$env:WHYNOTRUN_CACHE_DIR = "$env:TEMP\whynotrun-demo-cache"
Remove-Item -Recurse -Force $env:WHYNOTRUN_CACHE_DIR -ErrorAction SilentlyContinue
```

Use `node <path-to-whynotrun>\dist\cli\index.js` instead of `npx whynotrun` until the package is
published. A short alias helps: `function whynotrun { node C:\path\to\whynotrun\dist\cli\index.js @args }`.

## 4. Record

Open ScreenToGif → **Recorder**, place the frame over the terminal, and press **F7** to start.
Type at a normal speed and leave **2 seconds** after each output so people can read it.

| Scene | Type | What people see |
|---|---|---|
| 1 | `whynotrun` | The report: ✖ dependencies not installed, ⚠ `.env` is missing, and how to start the app |
| 2 | `npm install` | (You can cut most of the waiting in the editor) |
| 3 | `copy .env.example .env` | — |
| 4 | Press **Enter** in whynotrun's prompt | The new report and `✔ Fixed: ...` for each problem |
| 5 | `whynotrun explain "Error: listen EADDRINUSE :::5173"` | The explanation of the error |

Press **F8** to stop.

## 5. Edit and export

In the ScreenToGif editor:

1. Delete the frames at the start and end where nothing happens.
2. Shorten the `npm install` wait: select those frames → **Remove duplicates** or delete some.
3. **File → Save as → GIF**, with the **FFmpeg** or **Gifski** encoder and **10 to 15 fps**.
4. Keep it **under 5 MB**. If it is bigger, lower the fps or the window size.

Save it as `docs/assets/demo.gif`.

## 6. Add it to the READMEs

Below the badges in `README.md` and `README.es.md`:

```html
<p align="center">
  <img src="docs/assets/demo.gif" width="800" alt="whynotrun finds missing dependencies and a missing .env, and confirms the fix">
</p>
```

In `README.es.md`, translate the `alt` text: it is what screen readers say.
