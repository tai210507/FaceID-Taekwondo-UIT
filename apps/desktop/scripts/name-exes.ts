// Electrobun ships the Windows exes with empty version info, so Task Manager shows "cottontail.exe".
// Runs as the postBuild hook, before Electrobun packs the build into the update tarball.
import { rcedit } from "rcedit";

const { ELECTROBUN_OS, ELECTROBUN_BUILD_DIR, ELECTROBUN_APP_NAME, ELECTROBUN_APP_VERSION } = process.env;

if (ELECTROBUN_OS === "win") {
  if (!ELECTROBUN_BUILD_DIR || !ELECTROBUN_APP_NAME || !ELECTROBUN_APP_VERSION) {
    throw new Error("name-exes must run as Electrobun's postBuild hook");
  }
  const exes = await Array.fromAsync(
    new Bun.Glob("*/bin/{launcher,cottontail}.exe").scan({ cwd: ELECTROBUN_BUILD_DIR, absolute: true })
  );
  if (exes.length !== 2) throw new Error(`Expected launcher.exe and cottontail.exe, found ${exes.length}`);
  for (const exe of exes) {
    await rcedit(exe, {
      "version-string": {
        FileDescription: ELECTROBUN_APP_NAME,
        ProductName: ELECTROBUN_APP_NAME,
        CompanyName: "Taekwondo UIT",
        OriginalFilename: exe.split(/[\\/]/).at(-1),
      },
      // A Windows file version is numeric, so a nightly keeps its counter as the fourth part: 0.1.3-nightly.2 is 0.1.3.2.
      "file-version": ELECTROBUN_APP_VERSION.replace("-nightly.", "."),
      "product-version": ELECTROBUN_APP_VERSION,
    });
  }
  console.log(`Named ${exes.length} exes "${ELECTROBUN_APP_NAME}"`);
}
