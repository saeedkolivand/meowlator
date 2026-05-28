import type { Sample } from "./meow";

// Talk to the Rust backend for durable storage in the OS app-data dir.
// Falls back to in-memory if invoked outside Tauri (e.g. plain `vite dev`).
let invoke: ((cmd: string, args?: any) => Promise<any>) | null = null;

async function getInvoke() {
  if (invoke) return invoke;
  try {
    const mod = await import("@tauri-apps/api/core");
    invoke = mod.invoke;
  } catch {
    invoke = null;
  }
  return invoke;
}

export async function loadLibrary(): Promise<Sample[]> {
  const inv = await getInvoke();
  if (!inv) return [];
  try {
    const json: string = await inv("load_library");
    return json ? (JSON.parse(json) as Sample[]) : [];
  } catch (e) {
    console.warn("loadLibrary failed", e);
    return [];
  }
}

export async function saveLibrary(library: Sample[]): Promise<void> {
  const inv = await getInvoke();
  if (!inv) return; // dev-in-browser: skip persistence
  try {
    await inv("save_library", { json: JSON.stringify(library) });
  } catch (e) {
    console.warn("saveLibrary failed", e);
  }
}
