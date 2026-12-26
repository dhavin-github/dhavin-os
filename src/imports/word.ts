import type { readDocxParts } from "./docx";
import { withWorker, checkLength } from "./limits";

function parse(xml: string) {
  const document = new DOMParser().parseFromString(xml, "application/xml");
  if (document.querySelector("parsererror") || document.doctype) throw Error();
  return document.documentElement;
}

export async function wordText(bytes: Uint8Array<ArrayBuffer>) {
  const worker = new Worker(new URL("./docx.worker.ts", import.meta.url), {
    type: "module",
  });
  type Parts = Awaited<ReturnType<typeof readDocxParts>>;
  const parts = await withWorker(
    worker,
    () =>
      new Promise<Parts>((resolve, reject) => {
        worker.onmessage = ({ data }: MessageEvent<Parts | null>) =>
          data ? resolve(data) : reject(new Error());
        worker.postMessage(bytes, [bytes.buffer]);
      }),
  );
  const manifest = parse(parts.manifest);
  const packageNs =
    "http://schemas.openxmlformats.org/package/2006/content-types";
  if (
    manifest.localName !== "Types" ||
    manifest.namespaceURI !== packageNs ||
    !Array.from(manifest.getElementsByTagNameNS(packageNs, "Override")).some(
      (node) =>
        node.getAttribute("PartName") === "/word/document.xml" &&
        node.getAttribute("ContentType") ===
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml",
    )
  )
    throw Error();

  const root = parse(parts.body);
  const ns = root.namespaceURI;
  if (
    root.localName !== "document" ||
    (ns !== "http://schemas.openxmlformats.org/wordprocessingml/2006/main" &&
      ns !== "http://purl.oclc.org/ooxml/wordprocessingml/main")
  )
    throw Error();
  const body = root.getElementsByTagNameNS(ns, "body")[0];
  if (!body) throw Error();
  let output = "";
  function walk(element: Element, depth: number) {
    if (depth > 64) throw Error();
    if (
      element.namespaceURI !== ns ||
      ["del", "moveFrom", "instrText"].includes(element.localName)
    )
      return;
    if (element.localName === "t") {
      if (element.childElementCount) throw Error();
      output += element.textContent;
    } else if (element.localName === "tab") output += "\t";
    else if (element.localName === "br" || element.localName === "cr")
      output += "\n";
    else {
      for (
        let child = element.firstElementChild;
        child;
        child = child.nextElementSibling
      )
        walk(child, depth + 1);
      if (element.localName === "p" && output && !output.endsWith("\n\n"))
        output += "\n\n";
    }
    checkLength(output);
  }
  walk(body, 0);
  return output;
}
