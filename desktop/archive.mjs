import { createHash } from "node:crypto";
import { createWriteStream, readdirSync } from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";

import { ZipFile } from "yazl";

const executables = new Set([
  "nightjar",
  "chrome-sandbox",
  "chrome_crashpad_handler",
  "libEGL.so",
  "libGLESv2.so",
  "libffmpeg.so",
  "libvk_swiftshader.so",
  "libvulkan.so.1",
]);

export async function archive(source, file, prefix = "") {
  const zip = new ZipFile();
  const files = readdirSync(source, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative(source, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"),
    )
    .toSorted();
  zip.on("error", (error) => zip.outputStream.destroy(error));
  for (const name of files) {
    zip.addFile(path.join(source, name), prefix + name, {
      mtime: new Date(2000, 0, 1),
      forceDosTimestamp: true,
      mode: executables.has(name) ? 0o100755 : 0o100644,
      compress: !/\.(?:woff2|mp3)$/.test(name),
    });
  }
  const hash = createHash("sha256");
  zip.outputStream.on("data", (chunk) => hash.update(chunk));
  zip.end();
  await pipeline(zip.outputStream, createWriteStream(file));
  return `${hash.digest("hex")}  ${path.basename(file)}\n`;
}
