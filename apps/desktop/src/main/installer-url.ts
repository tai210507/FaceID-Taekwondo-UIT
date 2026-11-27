export type Channel = "stable" | "canary";

export const isChannel = (value: unknown): value is Channel =>
  value === "stable" || value === "canary";

/** The installer names as published to R2. scripts/build.ts names the artifacts to match. */
export function installerFile(channel: Channel, platform: string, arch: string): string {
  if (arch !== "x64" && arch !== "arm64") throw new Error(`Unsupported CPU: ${arch}`);
  // Only canary file names carry the channel. install.sh builds the same names.
  const app = channel === "canary" ? "TaekwondoUITFaceID-canary" : "TaekwondoUITFaceID";
  switch (platform) {
    case "win32":
      return `win-${arch}-Taekwondo-UIT-Face-ID-Setup.exe`;
    case "darwin":
      return `macos-${arch}-${app}.dmg`;
    case "linux":
      return `linux-${arch}-${app}.AppImage`;
    default:
      throw new Error(`Unsupported system: ${platform}`);
  }
}

/** `updatesBase` is the running channel's folder, such as https://faceid.tku.io.vn/canary. The target folder sits beside it. */
export function installerUrl(
  updatesBase: string,
  channel: Channel,
  platform: string,
  arch: string
): string {
  if (!updatesBase) throw new Error("This build has no update server");
  const file = installerFile(channel, platform, arch);
  return new URL(`../${channel}/${file}`, `${updatesBase.replace(/\/+$/, "")}/`).href;
}
