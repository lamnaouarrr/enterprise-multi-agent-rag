import type { NextFunction, Request, RequestHandler, Response } from "express";
import multer from "multer";

import { env } from "../config/env.js";
import { AppError } from "../errors/app-error.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.maxUploadSizeMb * 1024 * 1024,
    files: 1,
    fields: 5,
    parts: 6,
    headerPairs: 100
  }
});

function mapMulterError(error: multer.MulterError): AppError {
  if (error.code === "LIMIT_FILE_SIZE") {
    return new AppError({
      code: "FILE_TOO_LARGE",
      message: `File exceeds the ${env.maxUploadSizeMb} MB upload limit`,
      statusCode: 413
    });
  }

  if (error.code === "LIMIT_FILE_COUNT" || error.code === "LIMIT_UNEXPECTED_FILE") {
    return new AppError({
      code: "TOO_MANY_FILES",
      message: "Exactly one file using field name 'file' is allowed",
      statusCode: 400
    });
  }

  return new AppError({
    code: "INVALID_MULTIPART_REQUEST",
    message: "Invalid multipart upload",
    statusCode: 400
  });
}

export const singleDocumentUpload: RequestHandler = (
  request: Request,
  response: Response,
  next: NextFunction
) => {
  upload.single("file")(request, response, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      next(mapMulterError(error));
      return;
    }

    if (error) {
      next(
        new AppError({
          code: "INVALID_MULTIPART_REQUEST",
          message: "Invalid multipart upload",
          statusCode: 400
        })
      );
      return;
    }

    next();
  });
};
