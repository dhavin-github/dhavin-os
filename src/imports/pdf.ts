import { getDocument, PDFWorker } from "pdfjs-dist";
import type { TextContent } from "pdfjs-dist/types/src/display/api";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { withWorker, checkLength, ImportError } from "./limits";

export async function pdfText(bytes: Uint8Array<ArrayBuffer>) {
  const port = new Worker(workerUrl, { type: "module" });
  const worker = PDFWorker.create({ port, verbosity: 0 });
  try {
    return await withWorker(port, async () => {
      // Data only: no PDF viewer, annotation layer, script sandbox, fonts or URL.
      const task = getDocument({
        data: bytes,
        worker,
        verbosity: 0,
        stopAtErrors: true,
        enableXfa: false,
        useWorkerFetch: false,
        useWasm: false,
        useSystemFonts: false,
        disableFontFace: true,
        disableWorkerRendering: true,
        maxImageSize: 0,
      });
      try {
        const doc = await task.promise;
        if (doc.numPages > 50)
          throw new ImportError(
            "Split the PDF into parts of at most 50 pages.",
          );
        let text = "";
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i);
          const reader = page.streamTextContent().getReader();
          if (text) text += "\n\n";
          while (true) {
            const chunk = await reader.read();
            if (chunk.done) break;
            for (const item of (chunk.value as TextContent).items) {
              if ("str" in item) text += item.str + (item.hasEOL ? "\n" : "");
              checkLength(text);
            }
          }
          page.cleanup();
        }
        return text;
      } finally {
        await task.destroy();
      }
    });
  } finally {
    worker.destroy();
  }
}
