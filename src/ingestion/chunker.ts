import { AppError } from "../errors/app-error.js";
import type { ParsedDocument, ParsedPage } from "./parser.types.js";

export interface DocumentChunk {
  text: string;
  chunkIndex: number;
  pageNumber: number | null;
  lineStart?: number;
  lineEnd?: number;
  characterStart: number;
  characterEnd: number;
}

export interface ChunkingOptions {
  size: number;
  overlap: number;
}

function validateOptions(options: ChunkingOptions): void {
  if (
    !Number.isInteger(options.size) ||
    options.size <= 0 ||
    !Number.isInteger(options.overlap) ||
    options.overlap < 0 ||
    options.overlap >= options.size
  ) {
    throw new AppError({
      code: "INVALID_CHUNK_CONFIGURATION",
      message: "Chunk size must be positive and overlap must be smaller than size",
      statusCode: 500,
      expose: false
    });
  }
}

function preferredBoundary(text: string, start: number, hardEnd: number): number {
  if (hardEnd >= text.length) {
    return text.length;
  }

  const minimumBoundary = start + Math.floor((hardEnd - start) * 0.6);
  const window = text.slice(start, hardEnd);
  const paragraph = window.lastIndexOf("\n\n");

  if (paragraph >= minimumBoundary - start) {
    return start + paragraph + 2;
  }

  let sentenceEnd = -1;
  const sentencePattern = /[.!?](?:\s|$)/g;
  for (const match of window.matchAll(sentencePattern)) {
    sentenceEnd = (match.index ?? 0) + match[0].length;
  }

  if (sentenceEnd >= minimumBoundary - start) {
    return start + sentenceEnd;
  }

  const whitespace = Math.max(window.lastIndexOf(" "), window.lastIndexOf("\n"));
  return whitespace >= minimumBoundary - start ? start + whitespace + 1 : hardEnd;
}

function trimRange(text: string, start: number, end: number): { start: number; end: number } {
  let trimmedStart = start;
  let trimmedEnd = end;

  while (trimmedStart < trimmedEnd && /\s/.test(text[trimmedStart] ?? "")) {
    trimmedStart += 1;
  }

  while (trimmedEnd > trimmedStart && /\s/.test(text[trimmedEnd - 1] ?? "")) {
    trimmedEnd -= 1;
  }

  return { start: trimmedStart, end: trimmedEnd };
}

function lineNumberAt(text: string, position: number): number {
  let line = 1;
  for (let index = 0; index < position; index += 1) {
    if (text[index] === "\n") {
      line += 1;
    }
  }
  return line;
}

function chunkPage(
  page: ParsedPage,
  options: ChunkingOptions,
  firstChunkIndex: number
): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  let start = 0;

  while (start < page.text.length) {
    const hardEnd = Math.min(start + options.size, page.text.length);
    const end = preferredBoundary(page.text, start, hardEnd);
    const range = trimRange(page.text, start, end);

    if (range.end > range.start) {
      const chunk: DocumentChunk = {
        text: page.text.slice(range.start, range.end),
        chunkIndex: firstChunkIndex + chunks.length,
        pageNumber: page.pageNumber,
        characterStart: range.start,
        characterEnd: range.end
      };

      if (page.pageNumber === null) {
        chunk.lineStart = lineNumberAt(page.text, range.start);
        chunk.lineEnd = lineNumberAt(page.text, Math.max(range.start, range.end - 1));
      }

      chunks.push(chunk);
    }

    if (end >= page.text.length) {
      break;
    }

    start = Math.max(end - options.overlap, start + 1);
  }

  return chunks;
}

export function chunkDocument(
  document: ParsedDocument,
  options: ChunkingOptions
): DocumentChunk[] {
  validateOptions(options);

  const chunks: DocumentChunk[] = [];
  for (const page of document.pages) {
    chunks.push(...chunkPage(page, options, chunks.length));
  }

  if (chunks.length === 0) {
    throw new AppError({
      code: "EMPTY_DOCUMENT",
      message: "Document contains no extractable text",
      statusCode: 422
    });
  }

  return chunks;
}
