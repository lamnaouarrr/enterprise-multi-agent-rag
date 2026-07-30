import { chunkDocument } from "../src/ingestion/chunker.js";
import type { ParsedDocument } from "../src/ingestion/parser.types.js";

function parsedText(text: string): ParsedDocument {
  return {
    pages: [{ pageNumber: null, text, lineStart: 1, lineEnd: 1 }],
    pageCount: 1,
    extractedCharacterCount: text.length
  };
}

describe("deterministic document chunking", () => {
  it("returns deterministic output for identical input", () => {
    const document = parsedText("abcdefghijklmnopqrstuvwxyz");
    const options = { size: 10, overlap: 3 };

    expect(chunkDocument(document, options)).toEqual(chunkDocument(document, options));
  });

  it("preserves exact overlap when hard boundaries are required", () => {
    const chunks = chunkDocument(parsedText("abcdefghijklmnopqrstuvwxyz"), {
      size: 10,
      overlap: 3
    });

    expect(chunks[0]?.text.slice(-3)).toBe(chunks[1]?.text.slice(0, 3));
    expect(chunks[0]).toMatchObject({ characterStart: 0, characterEnd: 10 });
    expect(chunks[1]).toMatchObject({ characterStart: 7, characterEnd: 17 });
  });

  it("never combines content from two PDF pages", () => {
    const document: ParsedDocument = {
      pages: [
        { pageNumber: 1, text: "A".repeat(25) },
        { pageNumber: 2, text: "B".repeat(25) }
      ],
      pageCount: 2,
      extractedCharacterCount: 50
    };
    const chunks = chunkDocument(document, { size: 10, overlap: 2 });

    expect(chunks.every((chunk) => /^A+$/.test(chunk.text) || /^B+$/.test(chunk.text))).toBe(true);
    expect(chunks.filter((chunk) => chunk.pageNumber === 1)).not.toHaveLength(0);
    expect(chunks.filter((chunk) => chunk.pageNumber === 2)).not.toHaveLength(0);
  });

  it("always advances at the smallest valid chunk size", () => {
    const chunks = chunkDocument(parsedText("abcdef"), { size: 1, overlap: 0 });

    expect(chunks.map((chunk) => chunk.text)).toEqual(["a", "b", "c", "d", "e", "f"]);
  });

  it("rejects overlap that is not smaller than chunk size", () => {
    expect(() => chunkDocument(parsedText("abc"), { size: 2, overlap: 2 })).toThrow(
      "Chunk size must be positive"
    );
  });
});
