/** Client-side resume file text extraction (PDF, DOCX, TXT). */

export const ACCEPTED = ".pdf,.docx,.txt,.md";
export const MAX_FILE_MB = 5;

const MAX_PAGES = 10;
const MIN_TEXT = 50;

/** Normalises whitespace but keeps line breaks, so headings and bullets stay detectable. */
function tidy(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function extractResumeText(file: File): Promise<string> {
  const name = file.name.toLowerCase();

  if (file.size > MAX_FILE_MB * 1024 * 1024) {
    throw new Error(`That file is larger than ${MAX_FILE_MB} MB. Please upload a smaller one.`);
  }
  if (name.endsWith(".doc")) {
    throw new Error("Old .doc files aren't supported. Save it as .docx or PDF and try again.");
  }

  let text = "";

  if (name.endsWith(".txt") || name.endsWith(".md")) {
    text = tidy(await file.text());
  } else if (name.endsWith(".docx")) {
    try {
      const mammoth = await import(/* @vite-ignore */ "mammoth/mammoth.browser.js" as any);
      const buf = await file.arrayBuffer();
      const res = await (mammoth as any).extractRawText({ arrayBuffer: buf });
      text = tidy(String(res.value || ""));
    } catch {
      throw new Error("Couldn't read that DOCX file. Try saving it again, or upload a PDF.");
    }
  } else if (name.endsWith(".pdf")) {
    const pdfjs: any = await import("pdfjs-dist");
    const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    const buf = await file.arrayBuffer();
    try {
      const doc = await pdfjs.getDocument({ data: buf }).promise;
      const pages: string[] = [];
      const total = Math.min(doc.numPages, MAX_PAGES);
      for (let i = 1; i <= total; i++) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        let out = "";
        // hasEOL marks the end of a visual line, so keep it as a real line break
        for (const it of content.items as any[]) {
          out += it.str ?? "";
          out += it.hasEOL ? "\n" : " ";
        }
        pages.push(out);
      }
      text = tidy(pages.join("\n\n"));
    } catch (err: any) {
      if (err?.name === "PasswordException") {
        throw new Error("This PDF is password-protected. Remove the password and try again.");
      }
      throw new Error("Couldn't read that PDF. Try exporting it again, or upload a DOCX.");
    }
  } else {
    throw new Error("Unsupported file. Upload a PDF, DOCX or TXT resume.");
  }

  if (text.length < MIN_TEXT) {
    throw new Error(
      name.endsWith(".pdf")
        ? "This PDF has almost no readable text. It may be a scanned image. Export a text-based PDF or DOCX, or paste your resume text."
        : "That file has almost no text. Check that it's the right file.",
    );
  }

  return text;
}