// Bundles the main process, then for canary and stable packages the app and collects what the release publishes.
//   bun scripts/build.ts dev       bundles for a dev run. `--launch [electron args]` also starts it
//   bun scripts/build.ts canary    also builds this OS's installer into artifacts/
// UPDATES_URL is the update server's root, such as https://faceid.tku.io.vn. The channel folder goes under it.
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, join, resolve } from "node:path";

import type { Configuration } from "electron-builder";

import pkg from "../package.json";

const CHANNELS = {
  stable: {
    productName: "Taekwondo UIT Face ID",
    appId: "vn.taekwondouit.faceid",
    fileSuffix: "",
  },
  canary: {
    productName: "Taekwondo UIT Face ID (Canary)",
    appId: "vn.taekwondouit.faceid.canary",
    fileSuffix: "-canary",
  },
} as const;
const SHARED_WINDOWS_GUID = "d0e1224e-26ba-4d95-a45e-40a69e44ffc3";

const ROOT = resolve(import.meta.dir, "..");
const channel = process.argv[2];
if (channel !== "dev" && channel !== "canary" && channel !== "stable") {
  throw new Error("Usage: bun scripts/build.ts <dev|canary|stable>");
}
const updatesUrl = process.env.UPDATES_URL ? `${process.env.UPDATES_URL}/${channel}` : "";
const productName = CHANNELS[channel === "dev" ? "stable" : channel].productName;
const installIdentity =
  CHANNELS[process.platform === "win32" || channel === "dev" ? "stable" : channel];

async function bundle(entry: string, format: "esm" | "cjs", naming: string) {
  const result = await Bun.build({
    entrypoints: [join(ROOT, "src/main", entry)],
    outdir: join(ROOT, "out"),
    naming,
    target: "node",
    format,
    external: ["electron", "original-fs"],
    define: {
      FACEID_CHANNEL: JSON.stringify(channel),
      FACEID_UPDATES_URL: JSON.stringify(updatesUrl),
      FACEID_PRODUCT_NAME: JSON.stringify(productName),
      FACEID_INSTALL_NAME: JSON.stringify(installIdentity.productName),
      FACEID_UNINSTALL_GUID: JSON.stringify(SHARED_WINDOWS_GUID),
    },
  });
  if (!result.success) throw new AggregateError(result.logs, `Could not bundle ${entry}`);
}

// Windows Task Manager reads the name and icon from the running exe, so a Windows dev run uses a rebranded copy.
async function devElectron() {
  const dist = join(ROOT, "node_modules/electron/dist");
  const stock = join(dist, readFileSync(join(ROOT, "node_modules/electron/path.txt"), "utf8"));
  if (process.platform !== "win32") return stock;

  const exe = join(dist, "TaekwondoUITFaceID-Dev.exe");
  const stampFile = join(dist, "faceid-dev.json");
  const icon = join(ROOT, "assets/icon.ico");
  const { size, mtimeMs } = statSync(stock);
  const iconHash = createHash("sha256").update(readFileSync(icon)).digest("hex");
  const stamp = JSON.stringify({ productName, iconHash, size, mtimeMs });
  if (existsSync(exe) && existsSync(stampFile) && readFileSync(stampFile, "utf8") === stamp) {
    return exe;
  }

  try {
    copyFileSync(stock, exe);
  } catch (error) {
    if (!existsSync(exe) || (error as NodeJS.ErrnoException).code !== "EBUSY") throw error;
    console.warn("The app is running, so its exe keeps the old name and icon until it is closed.");
    return exe;
  }
  const { rcedit } = await import("rcedit");
  await rcedit(exe, {
    icon,
    "version-string": {
      FileDescription: productName,
      ProductName: productName,
      OriginalFilename: basename(exe),
    },
  });
  writeFileSync(stampFile, stamp);
  return exe;
}

rmSync(join(ROOT, "out"), { recursive: true, force: true });
await bundle("index.ts", "esm", "main.js");
// A sandboxed preload cannot be an ES module.
await bundle("preload.ts", "cjs", "preload.cjs");
if (channel === "dev") {
  const electron = await devElectron();
  const launch = process.argv.indexOf("--launch");
  if (launch !== -1) {
    const args = [electron, ".", ...process.argv.slice(launch + 1)];
    const running = Bun.spawn(args, { cwd: ROOT, stdio: ["inherit", "inherit", "inherit"] });
    process.exit(await running.exited);
  }
  process.exit(0);
}

const { Arch, build, Platform } = await import("electron-builder");

async function sevenZipResources() {
  if (process.platform !== "win32") return [];
  const req = createRequire(import.meta.url);
  const { getPath7za } = createRequire(req.resolve("electron-builder"))(
    "app-builder-lib/out/toolsets/7zip"
  ) as { getPath7za: () => Promise<string> };
  const sevenZip = await getPath7za();
  const root = resolve(sevenZip, "../..");
  return [
    { from: sevenZip, to: "7za.exe" },
    { from: join(root, "LICENSE.txt"), to: "7za-LICENSE.txt" },
  ];
}

const { fileSuffix } = CHANNELS[channel];
const identity = CHANNELS[process.platform === "win32" ? "stable" : channel];
const arch = process.arch === "arm64" ? "arm64" : "x64";
const files = `TaekwondoUITFaceID${fileSuffix}`;
// Names spell the CPU themselves: electron-builder's own ${arch} gives an x64 AppImage "x86_64".
// Update payloads carry the version, so publishing a release never changes a file an older manifest names, and each
// Windows blockmap keeps its own URL for differential updates.
const payload = (os: string, ext: string) => `faceid-${pkg.version}-${os}-${arch}.${ext}`;
// The version-less copies that install.ps1, install.sh and the Linux channel switch download (src/main/installer-url.ts).
const INSTALLER_COPIES: Partial<Record<NodeJS.Platform, [string, string]>> = {
  win32: [payload("win", "exe"), `win-${arch}-Taekwondo-UIT-Face-ID-Setup.exe`],
  linux: [payload("linux", "AppImage"), `linux-${arch}-${files}.AppImage`],
};

rmSync(join(ROOT, "build"), { recursive: true, force: true, maxRetries: 3 });

const config: Configuration = {
  appId: identity.appId,
  productName: identity.productName,
  copyright: "© Taekwondo UIT",
  // Windows keeps only four numbers, so 0.1.3-canary.4 becomes 0.1.3.4.
  buildVersion: pkg.version.replace(/-(?:canary|nightly)\./, "."),
  directories: { output: "build", buildResources: "assets" },
  files: ["out/**/*", "package.json"],
  // electron-builder derives the install folder and updater cache from the package name.
  extraMetadata: { name: `faceid${identity.fileSuffix}` },
  extraResources: [
    { from: "../web/dist", to: "mainview" },
    { from: "assets", to: "assets", filter: ["icon.ico", "icon.png"] },
    ...(await sevenZipResources()),
  ],
  npmRebuild: false,
  publish: {
    provider: "generic",
    url: updatesUrl || "http://127.0.0.1/no-update-server",
    // R2, like S3, answers one byte range per request, so differential updates must not ask for several at once.
    useMultipleRangeRequest: false,
    // Windows and macOS manifests carry no CPU in their name, so arm64 builds get their own (src/main/updates.ts).
    channel: arch === "arm64" && process.platform !== "linux" ? "latest-arm64" : "latest",
  },
  win: { target: "nsis", icon: "assets/icon.ico" },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: false,
    createDesktopShortcut: false,
    guid: SHARED_WINDOWS_GUID,
    artifactName: payload("win", "exe"),
    installerIcon: "assets/icon.ico",
    uninstallerIcon: "assets/icon.ico",
    installerSidebar: "installer/welcome.bmp",
    uninstallerSidebar: "installer/welcome.bmp",
    installerHeader: "installer/header.bmp",
    multiLanguageInstaller: true,
    installerLanguages: ["en_US", "vi_VN"],
    displayLanguageSelector: true,
    include: join(ROOT, "installer/installer.nsh"),
  },
  mac: {
    target: ["dmg", "zip"],
    // A ready .icns, because converting a PNG spawns process.execPath, and the conversion never finishes under Bun.
    icon: "assets/icon.icns",
    category: "public.app-category.education",
    // Ad-hoc signed: Apple Silicon refuses to launch an unsigned app, and the club has no Developer ID.
    identity: "-",
    hardenedRuntime: false,
    // The zip feeds the update manifest. Staff install from the disk image.
    artifactName: payload("macos", "zip"),
    extendInfo: { NSCameraUsageDescription: "Recognizes members' faces to mark attendance." },
  },
  linux: {
    target: "AppImage",
    icon: "assets/icon.png",
    category: "Office",
    artifactName: payload("linux", "AppImage"),
  },
  dmg: { artifactName: `macos-${arch}-${files}.dmg` },
};

/** Copies the installers and update manifests out of build/, leaving the unpacked app and builder logs behind. */
function copyArtifacts() {
  const from = join(ROOT, "build");
  const to = join(ROOT, "artifacts");
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to);
  for (const name of readdirSync(from)) {
    if (/^faceid-|\.(dmg|blockmap)$|^latest.*\.yml$/.test(name)) {
      copyFileSync(join(from, name), join(to, name));
    }
  }
  const copy = INSTALLER_COPIES[process.platform];
  if (copy) copyFileSync(join(from, copy[0]), join(to, copy[1]));
  console.log(`Artifacts: ${readdirSync(to).join(", ")}`);
}

await build({
  targets: Platform.current().createTarget(undefined, Arch[arch]),
  config,
  publish: "never",
});
copyArtifacts();
