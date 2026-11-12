// Electrobun ships the Windows exes with empty version info, so Task Manager shows "bun.exe".
// Runs as the postBuild hook, before Electrobun packs the build into the update tarball.
import { dlopen, FFIType, ptr } from "bun:ffi";
import { rcedit } from "rcedit";

// Electrobun adds the app icon to bun.exe as group 1 but leaves Bun's own group "IDI_MYICON", whose image id now
// resolves to our 16 px entry. Named groups sort first, so anything reading the exe's icon (docks, Explorer)
// got that 16 px image stretched to 256.
function dropBunIconGroup(exe: string) {
  const { symbols: kernel32 } = dlopen("kernel32.dll", {
    BeginUpdateResourceW: { args: [FFIType.ptr, FFIType.i32], returns: FFIType.ptr },
    UpdateResourceW: {
      args: [FFIType.ptr, FFIType.u64, FFIType.ptr, FFIType.u16, FFIType.ptr, FFIType.u32],
      returns: FFIType.i32,
    },
    EndUpdateResourceW: { args: [FFIType.ptr, FFIType.i32], returns: FFIType.i32 },
  });
  const RT_GROUP_ICON = 14,
    LANG_EN_US = 1033;
  const path = Buffer.from(`${exe}\0`, "utf16le");
  const group = Buffer.from("IDI_MYICON\0", "utf16le");
  const handle = kernel32.BeginUpdateResourceW(ptr(path), 0);
  // A null data pointer deletes the resource.
  const deleted =
    handle && kernel32.UpdateResourceW(handle, RT_GROUP_ICON, ptr(group), LANG_EN_US, null, 0);
  if (!handle || !kernel32.EndUpdateResourceW(handle, deleted ? 0 : 1) || !deleted) {
    throw new Error(`Could not remove Bun's icon group from ${exe}`);
  }
}

const { ELECTROBUN_OS, ELECTROBUN_BUILD_DIR, ELECTROBUN_APP_NAME, ELECTROBUN_APP_VERSION } =
  process.env;

if (ELECTROBUN_OS === "win") {
  if (!ELECTROBUN_BUILD_DIR || !ELECTROBUN_APP_NAME || !ELECTROBUN_APP_VERSION) {
    throw new Error("name-exes must run as Electrobun's postBuild hook");
  }
  const exes = await Array.fromAsync(
    new Bun.Glob("*/bin/{launcher,bun}.exe").scan({ cwd: ELECTROBUN_BUILD_DIR, absolute: true })
  );
  if (exes.length !== 2) throw new Error(`Expected launcher.exe and bun.exe, found ${exes.length}`);
  for (const exe of exes) {
    await rcedit(exe, {
      "version-string": {
        FileDescription: ELECTROBUN_APP_NAME,
        ProductName: ELECTROBUN_APP_NAME,
        CompanyName: "Taekwondo UIT",
        OriginalFilename: exe.split(/[\\/]/).at(-1),
      },
      // Windows file versions are numeric: 0.1.3-nightly.2 becomes 0.1.3.2.
      "file-version": ELECTROBUN_APP_VERSION.replace("-nightly.", "."),
      "product-version": ELECTROBUN_APP_VERSION,
    });
    if (exe.endsWith("bun.exe")) dropBunIconGroup(exe);
  }
  console.log(`Named ${exes.length} exes "${ELECTROBUN_APP_NAME}"`);
}
