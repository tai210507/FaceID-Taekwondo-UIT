import { join, normalize } from "node:path";

import { BrowserWindow, PATHS, Updater } from "electrobun/main";

const DEV_SERVER_URL = "http://localhost:3001";
// Must match the desktop origin trusted in packages/backend/convex/auth.ts.
const DESKTOP_PORT = 47821;

/**
 * Serves the bundled web app over http://localhost instead of views://. CEF gives views:// pages an opaque
 * ("null") origin, which Better Auth's CSRF check rejects on sign-in, and it serves .wasm with a JavaScript
 * MIME type, which breaks ONNX Runtime's streaming compile. A real localhost origin fixes both and is still a
 * secure context for the camera.
 */
function serveBundle(): string {
  const root = join(PATHS.VIEWS_FOLDER, "mainview");
  Bun.serve({
    hostname: "127.0.0.1",
    port: DESKTOP_PORT,
    async fetch(request) {
      const path = normalize(decodeURIComponent(new URL(request.url).pathname)).replace(
        /^([/\\])+/,
        "",
      );
      const file = Bun.file(join(root, path));
      if (!path.startsWith("..") && path !== "" && (await file.exists())) return new Response(file);
      return new Response(Bun.file(join(root, "index.html")));
    },
  });
  return `http://localhost:${DESKTOP_PORT}/`;
}

async function getMainViewUrl(): Promise<string> {
  if ((await Updater.localInfo.channel()) === "dev") {
    try {
      await fetch(DEV_SERVER_URL, { method: "HEAD" });
      console.log(`HMR enabled: Using web dev server at ${DEV_SERVER_URL}`);
      return DEV_SERVER_URL;
    } catch {
      console.log("Web dev server not running. Run dev:hmr for live reload.");
    }
  }
  return serveBundle();
}

new BrowserWindow({
  title: "Taekwondo UIT · Điểm danh Face ID",
  url: await getMainViewUrl(),
  frame: { width: 1280, height: 820, x: 120, y: 120 },
});

console.log("Electrobun desktop shell started.");
