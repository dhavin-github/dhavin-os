import { ImportError, checkLength, utf8 } from "./limits";
import { isArchive, readArchive, type ArchivePreview } from "../archive";

function structured(root: object) {
  let output = "";
  let count = 0;
  function visit(value: unknown, path: string, depth: number) {
    if (depth > 12 || ++count > 4000)
      throw new ImportError("Split this JSON into smaller, less nested files.");
    if (value !== null && typeof value === "object") {
      if (depth && isArchive(value))
        throw new ImportError(
          "Choose one personal archive as a top-level JSON object.",
        );
      for (const [key, item] of Object.entries(value)) {
        visit(
          item,
          Array.isArray(value)
            ? path + "[" + key + "]"
            : (path ? path + "." : "") + key,
          depth + 1,
        );
      }
    } else if (value !== null && String(value).trim()) {
      if (
        typeof value === "number" &&
        (!Number.isFinite(value) ||
          (Number.isInteger(value) && !Number.isSafeInteger(value)))
      )
        throw new ImportError(
          "Use quoted strings for very large JSON numbers.",
        );
      output += (output ? "\n\n" : "") + path + ": " + value;
      checkLength(output);
    }
  }
  visit(root, "", 0);
  return output;
}

export async function extract(file: File): Promise<string | ArchivePreview> {
  const ext = /\.([a-z]+)$/i.exec(file.name)?.[1].toLowerCase();
  if (!ext || !["txt", "md", "markdown", "json", "pdf", "docx"].includes(ext))
    throw new ImportError("Choose TXT, Markdown, JSON, text PDF or DOCX.");
  if (!file.size || file.size > 5 * 1024 * 1024)
    throw new ImportError("Choose a nonempty file up to 5 MiB.");
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let text: string;
    if (ext === "pdf") {
      if (
        utf8(bytes.subarray(0, 5)) !== "%PDF-" ||
        !new TextDecoder().decode(bytes.subarray(-1024)).includes("%%EOF")
      )
        throw Error();
      text = await (await import("./pdf")).pdfText(bytes);
    } else if (ext === "docx") {
      if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw Error();
      text = await (await import("./word")).wordText(bytes);
    } else {
      const raw = utf8(bytes);
      if (raw.length > 256000)
        throw new ImportError(
          "Split the text file into smaller parts before importing.",
        );
      if (ext === "json") {
        const root: unknown = JSON.parse(raw);
        if (!root || typeof root !== "object") throw Error();
        const archive = await readArchive(root);
        if (archive) return archive;
        text = structured(root);
      } else text = raw;
    }
    checkLength(text);
    // Allow line endings and tabs but not binary controls or directional overrides.
    if (
      /[\x00-\x08\x0b\x0e-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/.test(text)
    )
      throw new ImportError(
        "Remove control characters or misleading text direction overrides.",
      );
    text = text.replace(/\r\n?|\f/g, "\n").trim();
    if (!text)
      throw new ImportError(
        "No readable text found. Scans and images need transcription first.",
      );
    return text;
  } catch (e) {
    // Parser and platform errors may include private input or paths.
    if (e instanceof ImportError) throw e;
    throw new ImportError(
      ext === "pdf" || ext === "docx"
        ? "Could not read the document. Use a valid, unprotected text PDF or DOCX without macros."
        : "Could not read this file. Check UTF-8 encoding and JSON structure.",
    );
  }
}
