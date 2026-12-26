import {
  Uint8ArrayReader,
  ZipReader,
  type FileEntry,
} from "@zip.js/zip.js/lib/zip-core-native.js";
import { utf8 } from "./limits";

async function xml(entry: FileEntry | undefined, max: number) {
  if (!entry || entry.uncompressedSize > max || entry.uncompressedSize < 1)
    throw Error();
  // Do not trust the ZIP directory's declared uncompressed size.
  const data = new Uint8Array(entry.uncompressedSize);
  let offset = 0;
  await entry.getData(
    new WritableStream<Uint8Array>({
      write(chunk) {
        if (offset + chunk.length > data.length) throw Error();
        data.set(chunk, offset);
        offset += chunk.length;
      },
    }),
    { checkSignature: true, checkOverlappingEntry: true, useWebWorkers: false },
  );
  if (offset !== data.length) throw Error();
  const source = utf8(data);
  if (/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)/i.test(source)) throw Error();
  return source;
}

export async function readDocxParts(bytes: Uint8Array) {
  const archive = new ZipReader(new Uint8ArrayReader(bytes), {
    strictness: "strict",
  });
  try {
    let count = 0;
    let body: FileEntry | undefined;
    let types: FileEntry | undefined;
    for await (const entry of archive.getEntriesGenerator()) {
      if (
        ++count > 512 ||
        entry.encrypted ||
        entry.symlink ||
        /vbaProject|activeX|embeddings\/|\.bin$/i.test(entry.filename)
      )
        throw Error();
      if (entry.directory) continue;
      if (entry.filename === "word/document.xml") body = entry;
      if (entry.filename === "[Content_Types].xml") types = entry;
    }
    const manifest = await xml(types, 128 * 1024);
    if (/macroEnabled|vbaProject/i.test(manifest)) throw Error();
    return { manifest, body: await xml(body, 2 * 1024 * 1024) };
  } finally {
    await archive.close();
  }
}
