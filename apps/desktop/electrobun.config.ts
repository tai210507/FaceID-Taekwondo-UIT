import type { ElectrobunConfig } from "electrobun";
import { version } from "./package.json";

const webBuildDir = "../web/dist";

export default {
  app: {
    name: "Taekwondo UIT Face ID",
    description: "Face ID attendance for the Taekwondo UIT club.",
    identifier: "vn.taekwondouit.faceid",
    version,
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
} satisfies ElectrobunConfig;
