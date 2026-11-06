import type { ElectrobunConfig } from "electrobun";
// Hutch's config loader drops named JSON imports: `import { version }` yields Electrobun's default "0.1.0".
import pkg from "./package.json";

const webBuildDir = "../web/dist";
// ELECTROBUN_BUILD_ENV comes from `electrobun build --env=<dev|canary|stable>`.
const { ELECTROBUN_BUILD_ENV, UPDATES_URL } = process.env;

export default {
  app: {
    name: "Taekwondo UIT Face ID",
    description: "Face ID attendance for the Taekwondo UIT club.",
    identifier: "vn.taekwondouit.faceid",
    version: pkg.version,
  },
  runtime: {
    exitOnLastWindowClosed: true,
  },
  scripts: {
    postBuild: "scripts/name-exes.ts",
  },
  build: {
    mainProcess: "cottontail",
    cottontail: {
      entrypoint: "src/bun/index.ts",
    },
    copy: {
      [webBuildDir]: "views/mainview",
    },
    watchIgnore: [`${webBuildDir}/**`],
    mac: {
      bundleCEF: true,
      defaultRenderer: "cef",
      icons: "assets/icon.iconset",
    },
    linux: {
      bundleCEF: true,
      defaultRenderer: "cef",
      icon: "assets/icon.png",
    },
    win: {
      bundleCEF: false,
      defaultRenderer: "native",
      autoGrantPermissions: ["camera"],
      icon: "assets/icon.ico",
    },
  },
  release: {
    baseUrl: UPDATES_URL ? `${UPDATES_URL}/${ELECTROBUN_BUILD_ENV}` : "",
    // Diffing the ~800 MB Linux tarball (it bundles CEF) took down both GitHub Linux runners.
    generatePatch: process.platform !== "linux",
  },
} satisfies ElectrobunConfig;
