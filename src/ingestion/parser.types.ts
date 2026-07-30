export interface ParsedPage {
  pageNumber: number | null;
  text: string;
  lineStart?: number;
  lineEnd?: number;
}

export interface ParsedDocument {
  pages: ParsedPage[];
  pageCount: number;
  extractedCharacterCount: number;
}

export interface DocumentParser {
  parse(buffer: Buffer): Promise<ParsedDocument>;
}
