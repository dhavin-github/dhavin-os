export class ImportError extends Error {}
export function utf8(bytes: Uint8Array) {
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}
export function checkLength(text: string) {
  if (text.length > 64000)
    throw new ImportError(
      "Split the document into parts of up to 64,000 characters.",
    );
}

// One disposable worker per file. Never fall back to running PDF parsing on the UI thread.
export async function withWorker<T>(worker: Worker, read: () => Promise<T>) {
  let timer: number | undefined;
  try {
    const failure = new Promise<never>((_, reject) => {
      worker.onerror = (event) => {
        event.preventDefault();
        reject(new Error());
      };
      worker.onmessageerror = () => reject(new Error());
      timer = window.setTimeout(
        () =>
          reject(
            new ImportError("Import took too long. Try a smaller document."),
          ),
        15000,
      );
    });
    return await Promise.race([read(), failure]);
  } finally {
    window.clearTimeout(timer);
    worker.terminate();
  }
}
