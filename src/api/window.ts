import { getCurrentWindow } from "@tauri-apps/api/window";

// The app's own window buttons (WIN-1). getCurrentWindow() runs per call, never at import,
// so jsdom tests can render TopBar (ARCHITECTURE §11).

export const minimizeWindow = () => getCurrentWindow().minimize();

// close(), never destroy(): it goes through RunEvent::Exit, which checkpoints the database.
export const closeWindow = () => getCurrentWindow().close();
