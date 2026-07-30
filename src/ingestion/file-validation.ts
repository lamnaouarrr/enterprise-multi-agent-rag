import path from "node:path";

import { AppError } from "../errors/app-error.js";

export type SupportedMimeType = "application/pdf" | "text/plain";

export interface ValidatedFile {
  originalName: string;
  mimeType: SupportedMimeType;
}

const expectedMimeTypes = {
  ".pdf": "application/pdf",
  ".txt": "text/plain"
} as const;

function normalizeFileName(originalName: string): string {
  const baseName = [...path.basename(originalName)]
    .filter((character) => {
      const codePoint = character.codePointAt(0) ?? 0;
      return codePoint > 31 && codePoint !== 127;
    })
    .join("")
    .trim();
  return baseName || "document";
}

function looksLikeBinaryText(buffer: Buffer): boolean {
  if (buffer.includes(0)) {
    return true;
  }

  if (buffer.length === 0) {
    return false;
  }

  let suspiciousBytes = 0;

  for (const byte of buffer) {
    const isAllowedControl = byte === 9 || byte === 10 || byte === 13;
    if (byte < 32 && !isAllowedControl) {
      suspiciousBytes += 1;
    }
  }

  return suspiciousBytes / buffer.length > 0.01;
}

export function validateUploadedFile(file: Express.Multer.File): ValidatedFile {
  const originalName = normalizeFileName(file.originalname);
  const extension = path.extname(originalName).toLowerCase();
  const expectedMimeType = expectedMimeTypes[extension as keyof typeof expectedMimeTypes];

  if (!expectedMimeType) {
    throw new AppError({
      code: "UNSUPPORTED_FILE_TYPE",
      message: "Only .pdf and .txt files are supported",
      statusCode: 415
    });
  }

  if (file.mimetype !== expectedMimeType) {
    throw new AppError({
      code: "FILE_TYPE_MISMATCH",
      message: "File extension and MIME type do not match",
      statusCode: 415
    });
  }

  if (expectedMimeType === "application/pdf" && !file.buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
    throw new AppError({
      code: "FILE_TYPE_MISMATCH",
      message: "File content does not match the declared PDF type",
      statusCode: 415
    });
  }

  if (expectedMimeType === "text/plain" && looksLikeBinaryText(file.buffer)) {
    throw new AppError({
      code: "FILE_TYPE_MISMATCH",
      message: "File content does not appear to be plain text",
      statusCode: 415
    });
  }

  return {
    originalName,
    mimeType: expectedMimeType
  };
}
