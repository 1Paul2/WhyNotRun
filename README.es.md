<p align="center">
  <img src="docs/assets/logo.svg" width="96" alt="Logo de whynotrun">
</p>

<h1 align="center">whynotrun</h1>

<p align="center">
  <strong>Descubre por qué tu proyecto no corre, y cómo arreglarlo.</strong><br>
  Del repositorio recién clonado a un entorno que funciona.
</p>

<p align="center">
  <a href="https://github.com/1Paul2/whynotrun/actions/workflows/ci.yml"><img src="https://github.com/1Paul2/whynotrun/actions/workflows/ci.yml/badge.svg?branch=main" alt="Estado de la CI"></a>
  <a href="https://www.npmjs.com/package/whynotrun"><img src="https://img.shields.io/npm/v/whynotrun" alt="Versión en npm"></a>
  <img src="https://img.shields.io/node/v/whynotrun" alt="Versión de Node.js">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="Licencia MIT"></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>Español</strong>
</p>

---

Clonas un proyecto, corres `npm run dev` y aparece una pared de errores. ¿Es la versión de Node.js?
¿Faltan dependencias? ¿El `.env` está vacío? ¿Otro programa usa el puerto?

**whynotrun** revisa tu proyecto y tu computadora, encuentra qué lo está bloqueando y explica cada
problema en palabras simples: **qué** está mal, **por qué** pasa y el **comando exacto** para arreglarlo.

> Por ahora los mensajes de la herramienta están en inglés. La versión en español (`--lang es`) está en la [hoja de ruta](#hoja-de-ruta).

```console
$ npx whynotrun

🩺 whynotrun: checking C:\Users\tu-usuario\proyectos\mi-app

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

## Índice

- [¿Por qué whynotrun?](#por-qué-whynotrun)
- [Características](#características)
- [Inicio rápido](#inicio-rápido)
- [Instalación](#instalación)
- [Uso](#uso)
  - [`doctor`: revisar un proyecto](#doctor-revisar-un-proyecto)
  - [Desde un link: descargar y revisar](#desde-un-link-descargar-y-revisar)
  - [`verify`: ver qué arreglaste](#verify-ver-qué-arreglaste)
  - [`explain`: entender un error](#explain-entender-un-error)
- [Qué revisa](#qué-revisa)
- [Uso en CI](#uso-en-ci)
- [Privacidad y seguridad](#privacidad-y-seguridad)
- [Sistemas compatibles](#sistemas-compatibles)
- [Preguntas frecuentes](#preguntas-frecuentes)
- [Hoja de ruta](#hoja-de-ruta)
- [Cómo contribuir](#cómo-contribuir)
- [Licencia](#licencia)

## ¿Por qué whynotrun?

Preparar el proyecto de otra persona es de lo más frustrante de programar, sobre todo cuando estás
empezando o entras a un equipo nuevo. Los errores son confusos, y la respuesta casi siempre es algo
pequeño: la versión equivocada de Node.js, un `npm install` olvidado, una variable que falta en el `.env`.

Existen otras herramientas, pero suelen mostrar solo `Error: X`, funcionan con un solo framework o se
olvidan de Windows. whynotrun es distinta:

- **Explicaciones humanas.** Cada problema viene con *por qué pasa* y *cómo arreglarlo*, nunca solo un código de error.
- **Pensada para principiantes**, y para equipos que reciben gente nueva.
- **Windows es de primera clase.** Comandos para PowerShell, `winget`, `nvm-windows`, `netstat` y `taskkill`, y entiende también los mensajes de un Windows en español.
- **Segura por diseño.** Solo lee. Nunca modifica tus archivos, nunca ejecuta tus scripts y nunca muestra tus secretos.
- **Cierra el ciclo.** Después de arreglar, `whynotrun verify` te dice qué quedó arreglado y qué falta.

## Características

- 🩺 **Un solo comando** revisa Node.js, Git, el gestor de paquetes, las dependencias, los lockfiles, el `.env`, los puertos y Docker.
- 🔗 **Dale un link**: descarga el repositorio, lo revisa y te da los pasos para correrlo, en orden.
- 🧭 **Comandos para copiar** en cada problema, adaptados a Windows, macOS o Linux.
- 🔎 **`explain`**: pegas un error de la terminal y te lo explica en palabras simples.
- ✅ **`verify`**: revisa de nuevo y te muestra qué arreglaste desde la última vez.
- ⏎ **Interactiva**: presiona Enter para revisar de nuevo después de arreglar.
- 🤖 **Salida `--json`** y códigos de salida para la CI.
- 🔒 **Nunca muestra secretos**: solo los *nombres* de las variables de entorno, nunca sus valores.

## Inicio rápido

Dentro de la carpeta del proyecto que no corre:

```bash
npx whynotrun
```

O dale el link de un proyecto que todavía no descargaste:

```bash
npx whynotrun https://github.com/usuario/proyecto
```

Eso es todo. Sin instalar nada y sin configurar nada.

## Instalación

Necesitas **Node.js 22.12 o más nuevo** para ejecutar whynotrun. Revisa tu versión con `node --version`.

| Cómo | Comando | Cuándo usarlo |
|---|---|---|
| Sin instalar | `npx whynotrun` | Para probarla, o para usarla de vez en cuando |
| Global | `npm install -g whynotrun` | Para tener el comando `whynotrun` en cualquier carpeta |
| En un proyecto | `npm install -D whynotrun` | Para compartirla con tu equipo (`npx whynotrun` usa esta copia) |

## Uso

```text
whynotrun [comando] [link-o-carpeta] [opciones]
```

| Comando | Qué hace |
|---|---|
| `doctor` | Revisa el proyecto y tu entorno. **Es el comando por defecto**: `whynotrun` solo lo ejecuta. |
| `verify` | Lo mismo que `doctor`, más lo que cambió desde la revisión anterior. |
| `explain` | Explica un mensaje de error de la terminal. |

Opciones generales: `-h, --help` y `-V, --version`.

### `doctor`: revisar un proyecto

```bash
whynotrun                                     # revisa la carpeta actual
whynotrun ./mi-app                            # revisa otra carpeta
whynotrun https://github.com/usuario/proyecto # descarga un proyecto y lo revisa
whynotrun doctor --json                       # salida para la CI y otros programas
```

| Opción | Descripción |
|---|---|
| `-p, --path <carpeta>` | Carpeta del proyecto a revisar. Por defecto, la carpeta actual. Con un link: la carpeta donde se descarga. |
| `--json` | Muestra el resultado en formato JSON. |
| `--no-interactive` | No ofrece revisar de nuevo con Enter (para scripts). |

Cada resultado tiene un ícono:

| Ícono | Significado |
|:-:|---|
| ✖ | **Error**: el proyecto no va a correr hasta que lo arregles. |
| ⚠ | **Aviso**: puede traer problemas; conviene arreglarlo. |
| ℹ | **Información**: es útil saberlo, no es un problema. |
| ✔ | **OK**: este chequeo pasó. |

Si hay problemas y estás usando una terminal, whynotrun ofrece revisar de nuevo:

```text
Press Enter to check again after fixing, or Ctrl+C to exit.
```

### Desde un link: descargar y revisar

Dale a `whynotrun` el link de un repositorio de GitHub, GitLab, Bitbucket u otro servidor de Git.
Descarga el proyecto en la carpeta actual (como `git clone`), lo revisa y termina con los pasos para
correrlo, en orden:

```console
$ npx whynotrun https://github.com/usuario/mi-app

📥 Downloading usuario/mi-app into C:\Users\tu\proyectos\mi-app ...
✔ Downloaded.

🩺 whynotrun: checking C:\Users\tu\proyectos\mi-app

✔ Node.js 24.19.0
...
✖ Dependencies are not installed
...

▶ To run this project:
  1. Go into the project folder
     cd mi-app
  2. Dependencies are not installed
     npm install
  3. .env file is missing
     copy .env.example .env
  4. Start the app
     npm run dev
     This is a React + Vite project. It usually opens at http://localhost:5173

1 error, 1 warning. Fix them and run: whynotrun verify
```

- El link puede ser `https://github.com/usuario/proyecto`, una página dentro del repo (`.../tree/main`), `github.com/usuario/proyecto` o SSH (`git@github.com:usuario/proyecto.git`).
- Descarga solo la última versión (`git clone --depth 1`). Si lo corres de nuevo con el mismo link, revisa la copia que ya está.
- Nunca pide contraseña. Para un repositorio **privado**, descárgalo tú con `git clone` y corre `whynotrun` adentro.
- Si ya existe una carpeta con el mismo nombre y no es ese repositorio, whynotrun no la toca.

### `verify`: ver qué arreglaste

Hace los mismos chequeos que `doctor` y los compara con la última revisión del mismo proyecto:

```console
$ whynotrun verify
...
All good: 6 checks passed.

Since the last check (1/12/2026, 9:29:48):
  ✔ Fixed: Dependencies are not installed
  ✔ Fixed: .env file is missing
```

Acepta las mismas opciones que `doctor`.

### `explain`: entender un error

Pega el error entre comillas, o envíaselo con una tubería (`|`):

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

Reconoce:

| Error | Qué significa |
|---|---|
| `EADDRINUSE` | El puerto ya está en uso |
| `ECONNREFUSED` | Nada responde en ese puerto (reconoce PostgreSQL, MySQL, MongoDB, Redis y SQL Server) |
| `Cannot find module` | Falta una librería, o un archivo del proyecto tiene mal el nombre o la ruta |
| `no se reconoce como un comando interno o externo`, `command not found` | La terminal no encuentra un comando (cmd, PowerShell, bash y zsh, en inglés y en español) |
| `ERR_REQUIRE_ESM` | Una librería solo funciona con `import`, no con `require()` |
| `EACCES` | Permiso denegado |
| `ENOTFOUND` | No se encontró el nombre del servidor |
| `Cannot connect to the Docker daemon` | Docker no está en marcha |
| `ERR_OSSL_EVP_UNSUPPORTED` | Herramientas de compilación viejas con un Node.js nuevo |

## Qué revisa

| Chequeo | Qué mira | Ejemplo de lo que sugiere |
|---|---|---|
| **Node.js** | Tu versión contra `.nvmrc`, `.node-version` y `engines.node` | `nvm install 22` + `nvm use 22` |
| **Git** | Que esté instalado, que la carpeta sea un repositorio, y que tenga `user.name` y `user.email` | `winget install Git.Git`, `git config --global user.email "..."` |
| **Gestor de paquetes** | npm, pnpm, yarn o bun, según `packageManager` o el lockfile; que esté instalado y en la versión correcta | `corepack enable` |
| **Lockfiles** | Lockfiles de gestores distintos; dependencias más viejas que el lockfile (por ejemplo, después de un `git pull`) | `npm install` |
| **Dependencias** | Que exista `node_modules` con todas las dependencias; que `package.json` sea válido | `npm install` |
| **Variables de entorno** | `.env` contra `.env.example` (solo nombres), `.env` en `.gitignore`, variables que usa el código y no están definidas | `copy .env.example .env` |
| **Puertos** | `PORT` del `.env` y el puerto por defecto del framework (Vite 5173, Next.js 3000) | En Windows: `taskkill /PID 1234 /F`, con el nombre del programa |
| **Docker** | Solo si hay un `Dockerfile` o archivo de compose: que esté instalado y en marcha | Abrir Docker Desktop |
| **Cómo arrancar** | Los scripts `dev` o `start`, y dónde se abre la app | `npm run dev` → `http://localhost:5173` |

Reconoce proyectos **Next.js**, **React + Vite**, **Vite** y **Express**.

## Uso en CI

`doctor` y `verify` terminan con código **1 si hay al menos un error** (los avisos no fallan), y con
**0** en caso contrario. Con `--json`, la salida es solo JSON y no se ofrece revisar de nuevo.
Ejemplo, acortado a un resultado:

```json
{
  "tool": "whynotrun",
  "version": "0.1.0",
  "path": "/home/runner/work/mi-app/mi-app",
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

Ejemplo de paso para GitHub Actions:

```yaml
- name: Revisar el entorno de desarrollo
  run: npx whynotrun doctor --json
```

`verify --json` incluye además `previousCheck` y `changes` (`fixed`, `stillThere` y `newProblems`).
Con un link, el JSON incluye también `download` (`repository`, `folder`, `status`) y `steps`.

## Privacidad y seguridad

whynotrun trata el proyecto que revisa como **datos no confiables**:

- **Solo lectura.** Nunca modifica archivos ni ejecuta arreglos: solo muestra comandos para que los copies.
- **Sin secretos.** Solo lee los **nombres** de las variables de entorno, nunca sus valores. La única excepción es `PORT`, y solo si es un número de puerto válido. Un test con secretos falsos lo comprueba en cada cambio.
- **Nunca ejecuta código del proyecto**: ni `npm run`, ni `postinstall`. Solo hace preguntas como `node --version` o `git --version`, y consulta los gestores de paquetes desde tu carpeta personal, porque yarn puede estar configurado para ejecutar un archivo del proyecto.
- **Sin red, salvo que le des un link.** No envía nada sobre ti ni sobre tus proyectos a ningún lado. Solo usa internet cuando le das un link, y únicamente para descargar ese repositorio con `git clone`. Acepta solo links `https://` y SSH (otros tipos de link de Git pueden ejecutar programas), nunca pide contraseña y nunca ejecuta nada del proyecto descargado. A Corepack no se le permite descargar nada durante los chequeos.
- **Historial.** `doctor` y `verify` recuerdan el último resultado (solo el identificador, la gravedad y el título de cada resultado) en tu carpeta de caché, no en el proyecto:
  - Windows: `%LOCALAPPDATA%\whynotrun`
  - macOS: `~/Library/Caches/whynotrun`
  - Linux: `~/.cache/whynotrun`

## Sistemas compatibles

whynotrun se prueba en **Windows, macOS y Linux**, con **Node.js 22 y 24**, en cada cambio.

| | Windows | macOS | Linux |
|---|:-:|:-:|:-:|
| Todos los chequeos | ✔ | ✔ | ✔ |
| Nombre y PID del programa que ocupa un puerto | ✔ | — | — |

Los detalles de cada chequeo están en las [limitaciones conocidas](docs/limitations.md) (en inglés).

## Preguntas frecuentes

<details>
<summary><strong>¿Modifica mis archivos o instala algo?</strong></summary>

No. whynotrun solo lee. Cada arreglo es un comando que **tú** decides ejecutar.
</details>

<details>
<summary><strong>¿Puedo revisar un repositorio privado desde su link?</strong></summary>

Desde el link no: whynotrun nunca pide contraseñas. Descárgalo tú con `git clone` (Git te va a
pedir tu inicio de sesión), entra a la carpeta y corre `npx whynotrun`.
</details>

<details>
<summary><strong>¿Cuál es la diferencia entre un error y un aviso?</strong></summary>

Un **error** (✖) significa que el proyecto no va a correr hasta que lo arregles, por ejemplo si faltan
las dependencias. Un **aviso** (⚠) puede traer problemas pero no siempre impide que corra, por ejemplo
un `.env` que no está en `.gitignore`. Solo los errores hacen que el código de salida sea 1.
</details>

<details>
<summary><strong>Mostró un problema que no es real. ¿Qué hago?</strong></summary>

Es un error de whynotrun y queremos saberlo. Por favor [abre un issue](https://github.com/1Paul2/whynotrun/issues/new/choose)
con la salida de `whynotrun doctor --json` (nunca incluye tus secretos).
</details>

<details>
<summary><strong>¿Cómo quito los colores?</strong></summary>

Define la variable de entorno `NO_COLOR`, o envía la salida a un archivo: los colores se apagan solos.
</details>

<details>
<summary><strong>Mi Node.js es anterior a 22.12. ¿Puedo usarla igual?</strong></summary>

whynotrun necesita Node.js 22.12 o más nuevo para ejecutarse. Instálalo con [nvm](https://github.com/nvm-sh/nvm)
(o [nvm-windows](https://github.com/coreybutler/nvm-windows)) y después puedes volver a la versión que use tu proyecto.
</details>

<details>
<summary><strong>¿Funciona con proyectos de Python, Java o Go?</strong></summary>

Todavía no: la versión 0.1 es para proyectos de Node.js. Otros lenguajes están en la [hoja de ruta](#hoja-de-ruta).
</details>

## Hoja de ruta

- 🌐 Una página web: pegas un link y ves qué necesita un proyecto para correr, sin instalar nada
- 🌎 Mensajes en español (`--lang es`)
- 🗂️ Monorepos y workspaces
- 🐍 Proyectos de Python, Java, Go y Rust
- 🗄️ Revisión de la conexión a bases de datos
- 🧩 Plugins para chequeos propios
- 🧑‍💻 Extensión de VS Code
- 🧭 Un menú interactivo completo (recorrer los problemas con las flechas, copiar comandos)

Las ideas son bienvenidas: [abre un issue](https://github.com/1Paul2/whynotrun/issues).

## Cómo contribuir

Todas las contribuciones son bienvenidas, desde corregir una letra hasta agregar un chequeo nuevo.
Lee la [guía para contribuir](CONTRIBUTING.md) (en inglés) para preparar el proyecto y aprender a
agregar un chequeo, y por favor respeta nuestro [código de conducta](CODE_OF_CONDUCT.md).

Un buen lugar para empezar son los issues con la etiqueta
[`good first issue`](https://github.com/1Paul2/whynotrun/labels/good%20first%20issue).
Puedes escribir los issues en español.

## Licencia

[MIT](LICENSE) © Poll Garro Vargas

---

<p align="center">Hecho en Costa Rica 🇨🇷, para todas las personas que alguna vez perdieron una tarde con <code>npm run dev</code>.</p>
