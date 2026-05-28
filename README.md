# 🐱 Meowlator

A desktop app that learns what *your* cat's meows mean. It listens to the mic,
fingerprints each meow (MFCC audio features), and uses a k-nearest-neighbors
classifier trained on samples **you** label. No internet, no cloud — everything
stays on your machine.

Built with **React + TypeScript** (frontend) and **Rust + Tauri v2** (backend).

---

## How it works

1. Rust/Tauri opens a native window and handles saving your labeled library to disk.
2. The React UI captures the mic via the Web Audio API and computes MFCC
   features with [Meyda](https://meyda.js.org/).
3. When a loud-enough sound happens, it averages the audio features across the
   meow and runs KNN against everything you've labeled.
4. You confirm or correct the guess — that sample is added to the library and
   saved, so it gets smarter over time and survives restarts.

The accuracy comes entirely from the features (MFCC) + the algorithm (KNN) +
**how many samples you label**. Aim for ~10 per category. Also label a few
non-meows (door slams, your voice, TV) as **Noise** so it stops false-triggering.

---

## One-time setup (Windows)

You need three things installed:

1. **Node.js 20 LTS or newer** — https://nodejs.org
2. **Rust** (stable, via rustup) — https://rustup.rs
3. **Visual Studio 2022 Build Tools** with the **"Desktop development with C++"**
   workload — https://visualstudio.microsoft.com/downloads/
   (Tauri needs the MSVC C++ linker. This is the step people forget.)
4. **WebView2 runtime** — already on Windows 11; on older Windows install from
   Microsoft if prompted.

> First-time install of the above is ~30–60 min. You only do it once.

---

## Run it (development)

From the project folder:

```bash
npm install
npm run tauri dev
```

This opens the app in a native window with live reload. The first `tauri dev`
compiles Rust and takes a few minutes; later runs are fast.

When the app asks for **microphone permission**, allow it. (See troubleshooting
below if you don't get a prompt.)

---

## Build the standalone .exe (production)

```bash
npm run tauri build
```

The installer + executable land in:

```
src-tauri/target/release/bundle/
```

You'll get an `.msi` and/or `.exe` installer (under `msi/` or `nsis/`) and a
standalone `Meowlator.exe` in `src-tauri/target/release/`. Double-click to run —
no terminal, no dev server.

---

## Using the app

1. Press **Start listening**, allow mic access.
2. When your cat meows, the meter spikes and the dot turns orange.
3. Tap what she actually wanted (Food / Door / Attention / …). That teaches it.
4. After ~3 samples it starts guessing; after ~10 per category it gets good.
5. Correct wrong guesses — every correction makes it smarter.

Your labeled library is stored at:
`C:\Users\<you>\AppData\Roaming\com.meowlator.app\library.json`

---

## Troubleshooting

**Mic permission never prompts / getUserMedia fails on Windows.**
WebView2 sometimes needs the app to explicitly grant device permission. If you
hit this, the cleanest fix is to add the WebView2 permission handler in Rust.
Install the plugin-less approach: in `src-tauri/src/main.rs`, after building,
you can intercept permission requests. The quickest path that works for most
setups is to ensure WebView2 is updated; if it still fails, see the Tauri docs
section "Calling the frontend / webview permissions" for `getUserMedia`. The app
already runs the mic from the frontend, so no Rust audio code is needed.

**`tauri build` fails with a linker error (link.exe not found).**
The C++ Build Tools workload isn't installed. Re-run the VS Build Tools
installer and check "Desktop development with C++".

**`tauri` command not found.**
Run via `npm run tauri dev` (uses the local CLI from devDependencies), not a
global `tauri`.

---

## Project layout

```
meowlator-app/
├── index.html              # Vite entry
├── package.json
├── vite.config.ts
├── tsconfig.json
├── src/
│   ├── main.tsx            # React entry
│   ├── App.tsx             # UI: listening, prediction, labeling, library
│   ├── meow.ts             # MeowEngine: mic + MFCC + KNN (framework-agnostic)
│   ├── storage.ts          # bridge to Rust load/save commands
│   └── styles.css
└── src-tauri/
    ├── Cargo.toml
    ├── build.rs
    ├── tauri.conf.json     # window + bundle config
    ├── capabilities/
    │   └── default.json    # core permissions
    ├── icons/              # app icons
    └── src/
        └── main.rs         # load_library / save_library commands
```

---

## Where to improve accuracy next

- **More samples** — by far the biggest lever.
- **Feature normalization** — normalize MFCC vectors so loud and quiet meows
  compare fairly (a few lines in `meow.ts`).
- **YAMNet pre-filter** — run a small pretrained ONNX model to confirm "is this
  actually a cat" before classifying, cutting false triggers. Runnable from JS
  (onnxruntime-web) or Rust (`ort` crate).
- **Per-cat profiles** — if you have multiple cats, add an owner/cat selector and
  keep separate libraries.
