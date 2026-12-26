import { readDocxParts } from "./docx";

self.onmessage = async ({ data }: MessageEvent<Uint8Array>) => {
  try {
    self.postMessage(await readDocxParts(data));
  } catch {
    self.postMessage(null);
  }
};
