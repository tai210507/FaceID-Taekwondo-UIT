import type { ElectrobunConfig } from "electrobun";
import { version } from "./package.json";

const webBuildDir = "../web/dist";

export default {
  app: {
    name: "taekwondo-uit-faceid",
    identifier: "vn.taekwondouit.faceid",
    version,
  },
  runtime: {
    exitOnLastWindowClosed: true,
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
    },
    linux: {
      bundleCEF: true,
      defaultRenderer: "cef",
    },
    win: {
      bundleCEF: false,
      defaultRenderer: "native",
      autoGrantPermissions: ["camera"],
    },
  },
} satisfies ElectrobunConfig;
