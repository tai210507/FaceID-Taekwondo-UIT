// Bundles the main process, then for canary and stable packages the app and collects what the release publishes.
//   bun scripts/build.ts dev       bundles only, for `electron .`
//   bun scripts/build.ts canary    also builds this OS's installer into artifacts/
// UPDATES_URL is the update server's root, such as https://faceid.tku.io.vn. The channel folder goes under it.
import { copyFileSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import type { Configuration } from "electron-builder";

import pkg from "../package.json";

const CHANNELS = {
  stable: {
    productName: "Taekwondo UIT Face ID",
    appId: "vn.taekwondouit.faceid",
    fileSuffix: "",
    // Fixed so each channel's installer can find the other's uninstall entry (installer/installer.nsh).
    guid: "d0e1224e-26ba-4d95-a45e-40a69e44ffc3",
  },
  canary: {
    productName: "Taekwondo UIT Face ID (Canary)",
    appId: "vn.taekwondouit.faceid.canary",
    fileSuffix: "-canary",
    guid: "00af2e52-0c36-4985-b7e4-7eae51e0bca4",
  },
} as const;

const ROOT = resolve(import.meta.dir, "..");
const channel = process.argv[2];
if (channel !== "dev" && channel !== "canary" && channel !== "stable") {
  throw new Error("Usage: bun scripts/build.ts <dev|canary|stable>");
}
const updatesUrl = process.env.UPDATES_URL ? `${process.env.UPDATES_URL}/${channel}` : "";

async function bundle(entry: string, format: "esm" | "cjs", naming: string) {
  const result = await Bun.build({
    entrypoints: [join(ROOT, "src/main", entry)],
    outdir: join(ROOT, "out"),
    naming,
    target: "node",
    format,
    external: ["electron"],
    define: {
      FACEID_CHANNEL: JSON.stringify(channel),
      FACEID_UPDATES_URL: JSON.stringify(updatesUrl),
    },
  });
  if (!result.success) throw new AggregateError(result.logs, `Could not bundle ${entry}`);
}

rmSync(join(ROOT, "out"), { recursive: true, force: true });
await bundle("index.ts", "esm", "main.js");
// A sandboxed preload cannot be an ES module.
await bundle("preload.ts", "cjs", "preload.cjs");
if (channel === "dev") process.exit(0);

const { Arch, build, Platform } = await import("electron-builder");

const { productName, appId, fileSuffix, guid } = CHANNELS[channel];
const other = CHANNELS[channel === "stable" ? "canary" : "stable"];
const arch = process.arch === "arm64" ? "arm64" : "x64";
const files = `TaekwondoUITFaceID${fileSuffix}`;
// Names spell the CPU themselves: electron-builder's own ${arch} gives an x64 AppImage "x86_64".
// Update payloads carry the version, so publishing a release never changes a file an older manifest names, and each
// Windows blockmap keeps its own URL for differential updates.
const payload = (os: string, ext: string) => `faceid-${pkg.version}-${os}-${arch}.${ext}`;
// The version-less copies that install.ps1, install.sh and the channel switch download (src/main/installer-url.ts).
const INSTALLER_COPIES: Partial<Record<NodeJS.Platform, [string, string]>> = {
  win32: [payload("win", "exe"), `win-${arch}-Taekwondo-UIT-Face-ID-Setup.exe`],
  linux: [payload("linux", "AppImage"), `linux-${arch}-${files}.AppImage`],
};

// makensis resolves an !include against its own working directory, so the generated file names the static one absolutely.
rmSync(join(ROOT, "build"), { recursive: true, force: true, maxRetries: 3 });
mkdirSync(join(ROOT, "build"));
const include = join(ROOT, "build/installer.nsh");
writeFileSync(
  include,
  [
    `!define OTHER_UNINSTALL_KEY "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${other.guid}"`,
    `!include "${join(ROOT, "installer/installer.nsh")}"`,
    "",
  ].join("\n")
);

const config: Configuration = {
  appId,
  productName,
  copyright: "© Taekwondo UIT",
  // Windows keeps only four numbers, so 0.1.3-nightly.4 becomes 0.1.3.4.
  buildVersion: pkg.version.replace("-nightly.", "."),
  directories: { output: "build", buildResources: "assets" },
  files: ["out/**/*", "package.json"],
  // The install folder and the updater's cache take this name. Each channel needs its own, because installing one
  // channel runs the other's uninstaller, which keeps deleting files after it returns.
  extraMetadata: { name: `faceid${fileSuffix}` },
  extraResources: [{ from: "../web/dist", to: "mainview" }],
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
    guid,
    artifactName: payload("win", "exe"),
    installerIcon: "assets/icon.ico",
    uninstallerIcon: "assets/icon.ico",
    installerSidebar: "installer/welcome.bmp",
    uninstallerSidebar: "installer/welcome.bmp",
    installerHeader: "installer/header.bmp",
    multiLanguageInstaller: true,
    installerLanguages: ["en_US", "vi_VN"],
    displayLanguageSelector: true,
    include,
  },
  mac: {
    target: ["dmg", "zip"],
    icon: "assets/icon.iconset/icon_512x512@2x.png",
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
