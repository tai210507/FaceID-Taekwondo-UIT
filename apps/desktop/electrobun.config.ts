import type { ElectrobunConfig } from "electrobun";
// Hutch's config loader drops named JSON imports, so `import { version }` fell back to its default "0.1.0".
import pkg from "./package.json";

const webBuildDir = "../web/dist";
// Set by `electrobun build --env=<dev|canary|stable>`. Without UPDATES_URL (dev, forks) the app has no update source.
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
    generatePatch: true,
  },
} satisfies ElectrobunConfig;
