import { PasswordException, PDFParse } from "pdf-parse";

import { AppError } from "../errors/app-error.js";
import type { DocumentParser, ParsedDocument } from "./parser.types.js";

function normalizeExtractedText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export class PdfDocumentParser implements DocumentParser {
  public async parse(buffer: Buffer): Promise<ParsedDocument> {
    const parser = new PDFParse({
      data: new Uint8Array(buffer),
      stopAtErrors: true
    });

    try {
      const result = await parser.getText();
      const pages = result.pages.map((page) => ({
        pageNumber: page.num,
        text: normalizeExtractedText(page.text)
      }));
      const extractedCharacterCount = pages.reduce((total, page) => total + page.text.length, 0);

      if (extractedCharacterCount === 0) {
        throw new AppError({
          code: "NO_EXTRACTABLE_TEXT",
          message: "PDF contains no extractable text; scanned PDFs require OCR",
          statusCode: 422
        });
      }

      return {
        pages,
        pageCount: result.total,
        extractedCharacterCount
      };
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      if (error instanceof PasswordException) {
        throw new AppError({
          code: "PDF_PASSWORD_PROTECTED",
          message: "Password-protected PDFs are not supported",
          statusCode: 422
        });
      }

      throw new AppError({
        code: "PDF_PARSE_FAILED",
        message: "PDF could not be parsed",
        statusCode: 422
      });
    } finally {
      await parser.destroy().catch(() => undefined);
    }
  }
}
