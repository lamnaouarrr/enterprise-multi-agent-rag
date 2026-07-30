import { AppError } from "../errors/app-error.js";
import type { DocumentParser, ParsedDocument } from "./parser.types.js";

export class TextDocumentParser implements DocumentParser {
  public parse(buffer: Buffer): Promise<ParsedDocument> {
    let text: string;

    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch {
      throw new AppError({
        code: "INVALID_TEXT_ENCODING",
        message: "Text file must use valid UTF-8 encoding",
        statusCode: 422
      });
    }

    const normalizedText = text.replace(/\r\n?/g, "\n");

    if (!normalizedText.trim()) {
      throw new AppError({
        code: "EMPTY_DOCUMENT",
        message: "Document contains no extractable text",
        statusCode: 422
      });
    }

    const lineCount = normalizedText.split("\n").length;

    return Promise.resolve({
      pages: [
        {
          pageNumber: null,
          text: normalizedText,
          lineStart: 1,
          lineEnd: lineCount
        }
      ],
      pageCount: 1,
      extractedCharacterCount: normalizedText.length
    });
  }
}
