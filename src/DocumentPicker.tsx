import { useState } from "react";
import { readFiles, type DocumentPreview } from "./documents";
import { archiveDetails } from "./archive";
export function DocumentPicker({
  docs,
  change,
  busy,
  lock,
}: {
  docs: DocumentPreview[];
  change: (v: DocumentPreview[]) => void;
  busy: boolean;
  lock: (v: boolean) => void;
}) {
  const [error, warn] = useState("");
  async function choose(files: File[]) {
    if (busy || !files.length) return;
    lock(true);
    warn("");
    try {
      const { extract } = await import("./imports/extract");
      change(await readFiles(files, docs, extract));
    } catch (e) {
      warn(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Could not read these files. Try plain text.",
      );
    } finally {
      lock(false);
    }
  }
  return (
    <section
      className="documents"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void choose(Array.from(e.dataTransfer.files));
      }}
    >
      <label>
        Choose documents
        <input
          type="file"
          multiple
          accept=".txt,.md,.markdown,.json,.pdf,.docx"
          disabled={busy}
          onChange={(e) => {
            void choose(Array.from(e.currentTarget.files ?? []));
            e.currentTarget.value = "";
          }}
        />
      </label>
      <p className="fine">
        Or drop files here. TXT, Markdown, JSON, text PDF or DOCX. Up to 8
        files, 5 MiB each, 10 MiB total. Local preview only.
      </p>
      {busy && <p role="status">Reading locally…</p>}
      {error && <p role="alert">{error}</p>}
      {docs.map((d, i) => (
        <section key={i}>
          <details open>
            <summary>{d.name} · preview</summary>
            {d.items ? (
              <>
                <p className="fine">
                  personal-review-draft-1 · {d.items.length} items available for
                  review
                </p>
                {d.items.map((item, index) => (
                  <details key={index}>
                    <summary>{archiveDetails(item.reference)}</summary>
                    <p className="content">{item.text}</p>
                  </details>
                ))}
              </>
            ) : (
              <p className="content">{d.text}</p>
            )}
          </details>
          <button
            type="button"
            className="sub"
            disabled={busy}
            onClick={() => change(docs.filter((_, idx) => idx !== i))}
          >
            Remove file {i + 1}
          </button>
        </section>
      ))}
      {!!docs.length && (
        <p className="fine">
          Blank lines split ordinary documents. File names and files are not
          saved. Select individual passages to keep their reviewed wording,
          format, paragraph number and content fingerprint. Keeping a separate
          original excerpt is optional.
        </p>
      )}
    </section>
  );
}
