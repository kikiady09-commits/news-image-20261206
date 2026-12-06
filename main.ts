// news-image-20261206 — "THE WORLD TODAY" front page for Sunday 6 Dec 2026.
//
// The judged artifact is the PNG that sits next to this file. The picture
// itself was composed at build time (three photographic press panels plus
// a hand-drawn newspaper layout); this program does not draw anything.
// Its only job is to prove the committed PNG is intact and inside the
// competition limits, then hand an exact copy of those bytes to the
// grader. Because nothing is generated or edited here, running the
// program twice writes the same bytes twice.
//
// Try it locally:
//   MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Competition limits from the kit rules.
const BYTE_CAP = 1024 * 1024;
const SIDE_CAP = 1024;
const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_CHUNK_OVERHEAD = 12; // length (4) + type (4) + crc (4)

function fail(reason: string): never {
  console.error(`news-image-20261206: ${reason}`);
  process.exit(1);
}

function u32be(buf: Uint8Array, at: number): number {
  return (
    ((buf[at]! << 24) | (buf[at + 1]! << 16) | (buf[at + 2]! << 8) | buf[at + 3]!) >>>
    0
  );
}

function chunkType(buf: Uint8Array, at: number): string {
  return String.fromCharCode(buf[at]!, buf[at + 1]!, buf[at + 2]!, buf[at + 3]!);
}

// Walk every chunk from the signature to the end of the file. A PNG is
// whole only if each chunk's declared length lands exactly on the next
// chunk header and the walk finishes on an IEND chunk at the last byte.
function inspectChunks(png: Uint8Array): { width: number; height: number } {
  if (png.length < 8 + 8 + 13 + PNG_CHUNK_OVERHEAD) {
    fail("entry.png is too short to be a complete PNG.");
  }
  for (let i = 0; i < SIGNATURE.length; i++) {
    if (png[i] !== SIGNATURE[i]) {
      fail("entry.png does not start with the PNG signature.");
    }
  }
  let cursor = 8;
  let seenIhdr = false;
  let seenIend = false;
  let width = 0;
  let height = 0;
  while (cursor + 8 <= png.length) {
    const payload = u32be(png, cursor);
    const type = chunkType(png, cursor + 4);
    const dataStart = cursor + 8;
    const next = dataStart + payload + 4; // payload + crc
    if (next > png.length) {
      fail(`PNG chunk ${type} claims ${payload} bytes but the file ends first.`);
    }
    if (type === "IHDR") {
      if (seenIhdr || cursor !== 8 || payload !== 13) {
        fail("IHDR is misplaced or the wrong size; this is not a normal PNG.");
      }
      seenIhdr = true;
      width = u32be(png, dataStart);
      height = u32be(png, dataStart + 4);
    }
    if (type === "IEND") {
      if (payload !== 0 || next !== png.length) {
        fail("IEND is not the final 12 bytes of the file.");
      }
      seenIend = true;
    }
    cursor = next;
  }
  if (!seenIhdr) {
    fail("entry.png has no IHDR chunk.");
  }
  if (!seenIend || cursor !== png.length) {
    fail("entry.png has trailing bytes after IEND or no IEND at all.");
  }
  return { width, height };
}

function main(): void {
  const folder = dirname(fileURLToPath(import.meta.url));
  const source = join(folder, "entry.png");
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const target = join(outDir, "entry.png");

  let png: Buffer;
  try {
    png = readFileSync(source);
  } catch {
    fail(`cannot read ${source} — is entry.png committed next to main.ts?`);
  }

  if (png.length > BYTE_CAP) {
    fail(`entry.png is ${png.length} bytes, over the ${BYTE_CAP} byte cap.`);
  }
  const { width, height } = inspectChunks(png);
  if (width !== SIDE_CAP || height !== SIDE_CAP) {
    fail(
      `entry.png is ${width}x${height}; this page is laid out at exactly ` +
        `${SIDE_CAP}x${SIDE_CAP}, so a different size would be cropped or ` +
        `letterboxed by the grader instead of filling the page.`,
    );
  }
  if (width === 0 || height === 0) {
    fail("entry.png declares a zero width or height.");
  }

  // Only the output folder from the environment is ever written to.
  // Nothing is written next to the repository (the grader mounts it
  // read-only, so a relative path here would fail the run).
  mkdirSync(outDir, { recursive: true });
  writeFileSync(target, png);
  console.log(
    `news-image-20261206: copied ${width}x${height} PNG (${png.length} bytes) to ${target}`,
  );
}

main();
