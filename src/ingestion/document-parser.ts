import type { SupportedMimeType } from "./file-validation.js";
import type { DocumentParser, ParsedDocument } from "./parser.types.js";
import { PdfDocumentParser } from "./pdf-parser.js";
import { TextDocumentParser } from "./text-parser.js";

export class DocumentParserRegistry {
  public constructor(
    private readonly pdfParser: DocumentParser = new PdfDocumentParser(),
    private readonly textParser: DocumentParser = new TextDocumentParser()
  ) {}

  public parse(mimeType: SupportedMimeType, buffer: Buffer): Promise<ParsedDocument> {
    return mimeType === "application/pdf"
      ? this.pdfParser.parse(buffer)
      : this.textParser.parse(buffer);
  }
}
