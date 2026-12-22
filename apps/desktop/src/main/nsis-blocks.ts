import { open, type FileHandle } from "node:fs/promises";
import { inflateRawSync } from "node:zlib";

const FIRST_HEADER_SIZE = 28;
// 0xDEADBEEF followed by "NullsoftInst".
const FIRST_HEADER_MAGIC = Buffer.from("efbeadde4e756c6c736f6674496e7374", "hex");
const SEVEN_ZIP_MAGIC = Buffer.from("377abcaf271c", "hex");
const UNINSTALLER_FLAG = 1;
const COMPRESSED = 0x80000000;
// Every block besides the 7z payload is far smaller; a larger block means the installer layout changed.
const MAX_SMALL_BLOCK = 8 * 1024 * 1024;
const HEAD_BYTES = 1024 * 1024;

type Block = { offset: number; length: number; compressed: boolean };

/** What an electron-builder NSIS installer carries: where its 7z payload sits, and the uninstaller it writes. */
export type InstallerContents = {
  payload: { offset: number; length: number };
  uninstaller: Buffer;
};

// NSIS aligns its first header to 512 bytes, and the exe stub before it never contains one at that alignment.
function findFirstHeader(head: Buffer) {
  for (let at = 0; at + FIRST_HEADER_SIZE <= head.length; at += 512) {
    if (head.subarray(at + 4, at + 20).equals(FIRST_HEADER_MAGIC)) return at;
  }

  return -1;
}

async function readAt(file: FileHandle, offset: number, length: number) {
  const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, offset);
  if (bytesRead !== length) throw new Error(`Installer ends early at ${offset}`);

  return buffer;
}

async function listBlocks(file: FileHandle) {
  const { size } = await file.stat();
  const head = await readAt(file, 0, Math.min(HEAD_BYTES, size));
  const start = findFirstHeader(head);
  if (start < 0) throw new Error("Not an NSIS installer");

  // The archive length counts the first header and a 4-byte CRC at the end.
  const end = start + head.readUInt32LE(start + 24) - 4;
  if (end > size) throw new Error("Installer is truncated");

  const blocks: Block[] = [];
  let at = start + FIRST_HEADER_SIZE;
  while (at < end) {
    const word = (await readAt(file, at, 4)).readUInt32LE(0);
    const block = { offset: at + 4, length: word % COMPRESSED, compressed: word >= COMPRESSED };
    blocks.push(block);
    at = block.offset + block.length;
  }
  if (at !== end) throw new Error("Installer blocks do not add up");

  return blocks;
}

async function isSevenZipPayload(file: FileHandle, block: Block) {
  if (block.compressed || block.length <= SEVEN_ZIP_MAGIC.length) return false;
  const magic = await readAt(file, block.offset, SEVEN_ZIP_MAGIC.length);
  return magic.equals(SEVEN_ZIP_MAGIC);
}

/** Reads an NSIS installer without running it. Throws unless it holds one 7z payload and one uninstaller. */
export async function readInstaller(path: string): Promise<InstallerContents> {
  const file = await open(path, "r");
  try {
    const payloads: Block[] = [];
    const uninstallers: Buffer[] = [];

    for (const block of await listBlocks(file)) {
      if (await isSevenZipPayload(file, block)) payloads.push(block);
      if (block.length > MAX_SMALL_BLOCK) continue;

      const stored = await readAt(file, block.offset, block.length);
      const content = block.compressed ? inflateRawSync(stored) : stored;
      const header = findFirstHeader(content);
      if (header >= 0 && content.readUInt32LE(header) & UNINSTALLER_FLAG) {
        uninstallers.push(content);
      }
    }

    const [payload] = payloads;
    const [uninstaller] = uninstallers;
    if (!payload || !uninstaller || payloads.length > 1 || uninstallers.length > 1) {
      throw new Error(`Found ${payloads.length} payloads and ${uninstallers.length} uninstallers`);
    }

    return { payload: { offset: payload.offset, length: payload.length }, uninstaller };
  } finally {
    await file.close();
  }
}
