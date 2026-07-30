import { PDFDocument, StandardFonts } from "pdf-lib";
import request from "supertest";

import { createApp } from "../src/app.js";
import { logger } from "../src/config/logger.js";
import { InMemoryDocumentRepository } from "./support/in-memory-document.repository.js";

interface ErrorBody {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: {
      existingDocumentId?: string;
    };
  };
}

interface DocumentBody {
  document: {
    id: string;
    tenantId: string;
    originalName: string;
    mimeType: string;
    status: string;
    pageCount: number;
    chunkCount: number;
    extractedCharacterCount: number;
  };
  requestId: string;
}

interface ListBody {
  documents: Array<{
    tenantId: string;
  }>;
}

async function createPdf(pages: string[]): Promise<Buffer> {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);

  for (const text of pages) {
    const page = document.addPage([612, 792]);
    if (text) {
      page.drawText(text, { x: 50, y: 740, size: 12, font });
    }
  }

  return Buffer.from(await document.save({ useObjectStreams: false }));
}

function createTestContext() {
  const repository = new InMemoryDocumentRepository();
  return {
    repository,
    app: createApp({ documentRepository: repository })
  };
}

async function uploadText(
  app: ReturnType<typeof createApp>,
  tenantId: string,
  content: string,
  filename = "notes.txt"
): Promise<request.Response> {
  return request(app)
    .post("/api/v1/documents")
    .set("x-tenant-id", tenantId)
    .attach("file", Buffer.from(content, "utf8"), {
      filename,
      contentType: "text/plain"
    });
}

describe("document ingestion API", () => {
  it("preserves existing health and readiness behavior", async () => {
    const { app } = createTestContext();

    await request(app).get("/health").expect(200);
    const readiness = await request(app).get("/ready").expect(503);
    expect(readiness.body).toMatchObject({ checks: { mongodb: "not_configured" } });
  });

  it("rejects a missing tenant header", async () => {
    const { app } = createTestContext();
    const response = await request(app).get("/api/v1/documents").expect(400);

    expect((response.body as ErrorBody).error.code).toBe("TENANT_ID_REQUIRED");
  });

  it("rejects an invalid tenant header", async () => {
    const { app } = createTestContext();
    const response = await request(app)
      .get("/api/v1/documents")
      .set("x-tenant-id", "bad tenant!")
      .expect(400);

    expect((response.body as ErrorBody).error.code).toBe("INVALID_TENANT_ID");
  });

  it("trims a valid tenant header", async () => {
    const { app } = createTestContext();
    const response = await uploadText(app, "  tenant.one  ", "Tenant-scoped text.").then(
      (result) => result
    );

    expect(response.status).toBe(201);
    expect((response.body as DocumentBody).document.tenantId).toBe("tenant.one");
  });

  it("rejects a missing upload file", async () => {
    const { app } = createTestContext();
    const response = await request(app)
      .post("/api/v1/documents")
      .set("x-tenant-id", "tenant-a")
      .field("description", "missing file")
      .expect(400);

    expect((response.body as ErrorBody).error.code).toBe("FILE_REQUIRED");
  });

  it("uploads valid UTF-8 text and preserves line metadata", async () => {
    const { app, repository } = createTestContext();
    const response = await uploadText(app, "tenant-a", "Line one.\nLine two.\nLine three.").then(
      (result) => result
    );

    expect(response.status).toBe(201);
    const body = response.body as DocumentBody;
    expect(body.document).toMatchObject({
      tenantId: "tenant-a",
      originalName: "notes.txt",
      mimeType: "text/plain",
      status: "ready",
      pageCount: 1
    });
    expect(body.document.chunkCount).toBeGreaterThan(0);
    expect(repository.chunks[0]).toMatchObject({
      pageNumber: null,
      lineStart: 1,
      lineEnd: 3
    });
  });

  it("uploads a PDF and preserves one-based page metadata", async () => {
    const { app, repository } = createTestContext();
    const pdf = await createPdf(["First page evidence.", "Second page evidence."]);
    const response = await request(app)
      .post("/api/v1/documents")
      .set("x-tenant-id", "tenant-a")
      .attach("file", pdf, { filename: "evidence.pdf", contentType: "application/pdf" })
      .expect(201);

    const body = response.body as DocumentBody;
    expect(body.document.pageCount).toBe(2);
    expect(new Set(repository.chunks.map((chunk) => chunk.pageNumber))).toEqual(new Set([1, 2]));
    expect(repository.chunks.every((chunk) => !chunk.text.includes("First page evidence. Second"))).toBe(
      true
    );
  });

  it("rejects an unsupported extension", async () => {
    const { app } = createTestContext();
    const response = await request(app)
      .post("/api/v1/documents")
      .set("x-tenant-id", "tenant-a")
      .attach("file", Buffer.from("content"), {
        filename: "notes.csv",
        contentType: "text/plain"
      })
      .expect(415);

    expect((response.body as ErrorBody).error.code).toBe("UNSUPPORTED_FILE_TYPE");
  });

  it("rejects an unsupported MIME type", async () => {
    const { app } = createTestContext();
    const response = await request(app)
      .post("/api/v1/documents")
      .set("x-tenant-id", "tenant-a")
      .attach("file", Buffer.from("content"), {
        filename: "notes.txt",
        contentType: "application/octet-stream"
      })
      .expect(415);

    expect((response.body as ErrorBody).error.code).toBe("FILE_TYPE_MISMATCH");
  });

  it("rejects PDF signature mismatches", async () => {
    const { app } = createTestContext();
    const response = await request(app)
      .post("/api/v1/documents")
      .set("x-tenant-id", "tenant-a")
      .attach("file", Buffer.from("not a pdf"), {
        filename: "fake.pdf",
        contentType: "application/pdf"
      })
      .expect(415);

    expect((response.body as ErrorBody).error.code).toBe("FILE_TYPE_MISMATCH");
  });

  it("rejects invalid UTF-8 text", async () => {
    const { app } = createTestContext();
    const response = await request(app)
      .post("/api/v1/documents")
      .set("x-tenant-id", "tenant-a")
      .attach("file", Buffer.from([0xc3, 0x28]), {
        filename: "invalid.txt",
        contentType: "text/plain"
      })
      .expect(422);

    expect((response.body as ErrorBody).error.code).toBe("INVALID_TEXT_ENCODING");
  });

  it("rejects empty text and retains a sanitized failed record without chunks", async () => {
    const { app, repository } = createTestContext();
    const response = await uploadText(app, "tenant-a", " \r\n\t ").then((result) => result);

    expect(response.status).toBe(422);
    expect((response.body as ErrorBody).error.code).toBe("EMPTY_DOCUMENT");
    expect([...repository.documents.values()][0]).toMatchObject({
      status: "failed",
      failureCode: "EMPTY_DOCUMENT"
    });
    expect(repository.chunks).toHaveLength(0);
  });

  it("rejects a PDF with no extractable text", async () => {
    const { app } = createTestContext();
    const pdf = await createPdf([""]);
    const response = await request(app)
      .post("/api/v1/documents")
      .set("x-tenant-id", "tenant-a")
      .attach("file", pdf, { filename: "scan.pdf", contentType: "application/pdf" })
      .expect(422);

    expect((response.body as ErrorBody).error.code).toBe("NO_EXTRACTABLE_TEXT");
  });

  it("rejects oversized uploads", async () => {
    const { app } = createTestContext();
    const oversized = Buffer.alloc(10 * 1024 * 1024 + 1, 65);
    const response = await request(app)
      .post("/api/v1/documents")
      .set("x-tenant-id", "tenant-a")
      .attach("file", oversized, { filename: "large.txt", contentType: "text/plain" })
      .expect(413);

    expect((response.body as ErrorBody).error.code).toBe("FILE_TOO_LARGE");
  });

  it("rejects more than one uploaded file", async () => {
    const { app } = createTestContext();
    const response = await request(app)
      .post("/api/v1/documents")
      .set("x-tenant-id", "tenant-a")
      .attach("file", Buffer.from("first"), {
        filename: "first.txt",
        contentType: "text/plain"
      })
      .attach("file", Buffer.from("second"), {
        filename: "second.txt",
        contentType: "text/plain"
      })
      .expect(400);

    expect((response.body as ErrorBody).error.code).toBe("TOO_MANY_FILES");
  });

  it("rejects duplicates within one tenant with the existing document ID", async () => {
    const { app } = createTestContext();
    const first = await uploadText(app, "tenant-a", "Duplicate content.");
    const duplicate = await uploadText(app, "tenant-a", "Duplicate content.");

    expect(first.status).toBe(201);
    expect(duplicate.status).toBe(409);
    expect((duplicate.body as ErrorBody).error).toMatchObject({
      code: "DOCUMENT_ALREADY_EXISTS",
      details: {
        existingDocumentId: (first.body as DocumentBody).document.id
      }
    });
  });

  it("allows the same checksum in different tenants", async () => {
    const { app } = createTestContext();

    expect((await uploadText(app, "tenant-a", "Shared bytes.")).status).toBe(201);
    expect((await uploadText(app, "tenant-b", "Shared bytes.")).status).toBe(201);
  });

  it("lists only current-tenant metadata without chunk text", async () => {
    const { app } = createTestContext();
    await uploadText(app, "tenant-a", "Alpha confidential body.");
    await uploadText(app, "tenant-b", "Beta confidential body.");

    const response = await request(app)
      .get("/api/v1/documents")
      .set("x-tenant-id", "tenant-a")
      .expect(200);
    const serialized = JSON.stringify(response.body);

    expect(response.body).toMatchObject({
      pagination: { page: 1, limit: 20, totalItems: 1, totalPages: 1 }
    });
    expect(serialized).not.toContain("Alpha confidential body.");
    expect(serialized).not.toContain("Beta confidential body.");
    expect((response.body as ListBody).documents[0]?.tenantId).toBe("tenant-a");
  });

  it("validates listing pagination and status", async () => {
    const { app } = createTestContext();
    const invalidPage = await request(app)
      .get("/api/v1/documents?page=0")
      .set("x-tenant-id", "tenant-a")
      .expect(400);
    const invalidLimit = await request(app)
      .get("/api/v1/documents?limit=101")
      .set("x-tenant-id", "tenant-a")
      .expect(400);
    const invalidStatus = await request(app)
      .get("/api/v1/documents?status=unknown")
      .set("x-tenant-id", "tenant-a")
      .expect(400);

    expect((invalidPage.body as ErrorBody).error.code).toBe("VALIDATION_ERROR");
    expect((invalidLimit.body as ErrorBody).error.code).toBe("VALIDATION_ERROR");
    expect((invalidStatus.body as ErrorBody).error.code).toBe("VALIDATION_ERROR");
  });

  it("returns document metadata by ID", async () => {
    const { app } = createTestContext();
    const upload = await uploadText(app, "tenant-a", "Get this document.");
    const id = (upload.body as DocumentBody).document.id;
    const response = await request(app)
      .get(`/api/v1/documents/${id}`)
      .set("x-tenant-id", "tenant-a")
      .expect(200);

    expect((response.body as DocumentBody).document).toMatchObject({ id, status: "ready" });
    expect(JSON.stringify(response.body)).not.toContain("Get this document.");
  });

  it("returns 400 for a malformed ObjectId", async () => {
    const { app } = createTestContext();
    const response = await request(app)
      .get("/api/v1/documents/not-an-object-id")
      .set("x-tenant-id", "tenant-a")
      .expect(400);

    expect((response.body as ErrorBody).error.code).toBe("INVALID_DOCUMENT_ID");
  });

  it("returns 404 for missing and cross-tenant reads", async () => {
    const { app } = createTestContext();
    const upload = await uploadText(app, "tenant-a", "Private tenant document.");
    const id = (upload.body as DocumentBody).document.id;

    const crossTenant = await request(app)
      .get(`/api/v1/documents/${id}`)
      .set("x-tenant-id", "tenant-b")
      .expect(404);
    const missing = await request(app)
      .get("/api/v1/documents/000000000000000000000000")
      .set("x-tenant-id", "tenant-a")
      .expect(404);

    expect((crossTenant.body as ErrorBody).error.code).toBe("DOCUMENT_NOT_FOUND");
    expect((missing.body as ErrorBody).error.code).toBe("DOCUMENT_NOT_FOUND");
  });

  it("deletes the document and all associated chunks", async () => {
    const { app, repository } = createTestContext();
    const upload = await uploadText(app, "tenant-a", "Delete this document and its chunks.");
    const id = (upload.body as DocumentBody).document.id;

    expect(repository.chunks.some((chunk) => chunk.documentId === id)).toBe(true);
    await request(app)
      .delete(`/api/v1/documents/${id}`)
      .set("x-tenant-id", "tenant-a")
      .expect(204);
    expect(repository.documents.has(id)).toBe(false);
    expect(repository.chunks.some((chunk) => chunk.documentId === id)).toBe(false);
  });

  it("does not allow another tenant to delete a document", async () => {
    const { app, repository } = createTestContext();
    const upload = await uploadText(app, "tenant-a", "Protected from cross-tenant deletion.");
    const id = (upload.body as DocumentBody).document.id;
    const response = await request(app)
      .delete(`/api/v1/documents/${id}`)
      .set("x-tenant-id", "tenant-b")
      .expect(404);

    expect((response.body as ErrorBody).error.code).toBe("DOCUMENT_NOT_FOUND");
    expect(repository.documents.has(id)).toBe(true);
  });

  it("returns request IDs on ingestion errors", async () => {
    const { app } = createTestContext();
    const response = await request(app)
      .post("/api/v1/documents")
      .set("x-request-id", "ingestion-trace-1")
      .set("x-tenant-id", "tenant-a")
      .expect(400);

    expect((response.body as ErrorBody).error.requestId).toBe("ingestion-trace-1");
    expect(response.headers["x-request-id"]).toBe("ingestion-trace-1");
  });

  it("does not write raw buffers or full extracted text to normal logs", async () => {
    const { app } = createTestContext();
    const marker = "UNIQUE-SENSITIVE-DOCUMENT-CONTENT";
    const infoSpy = vi.spyOn(logger, "info");
    const errorSpy = vi.spyOn(logger, "error");
    const warnSpy = vi.spyOn(logger, "warn");

    expect((await uploadText(app, "tenant-a", marker)).status).toBe(201);

    const loggedArguments = [
      ...infoSpy.mock.calls,
      ...errorSpy.mock.calls,
      ...warnSpy.mock.calls
    ].flat();
    const directLogStrings = loggedArguments
      .filter((argument): argument is string => typeof argument === "string")
      .join(" ");
    const directLogObjects = loggedArguments.filter(
      (argument): argument is Record<string, unknown> =>
        typeof argument === "object" && argument !== null && !Buffer.isBuffer(argument)
    );

    expect(directLogStrings).not.toContain(marker);
    expect(loggedArguments.some((argument) => Buffer.isBuffer(argument))).toBe(false);
    expect(
      directLogObjects.some((argument) =>
        ["buffer", "file", "text", "content"].some((key) => Object.hasOwn(argument, key))
      )
    ).toBe(false);
  });

  it("returns 503 from document endpoints when MongoDB is not configured", async () => {
    const response = await request(createApp())
      .get("/api/v1/documents")
      .set("x-tenant-id", "tenant-a")
      .expect(503);

    expect((response.body as ErrorBody).error.code).toBe("DATABASE_NOT_READY");
  });

  it("returns 503 and leaves no chunks when persistence fails during completion", async () => {
    const { app, repository } = createTestContext();
    vi.spyOn(repository, "completeIngestion").mockRejectedValueOnce(
      new Error("simulated database failure")
    );

    const response = await uploadText(app, "tenant-a", "Persistence failure content.");

    expect(response.status).toBe(503);
    expect((response.body as ErrorBody).error.code).toBe("DATABASE_NOT_READY");
    expect(repository.chunks).toHaveLength(0);
    expect([...repository.documents.values()][0]).toMatchObject({
      status: "failed",
      failureCode: "DATABASE_NOT_READY"
    });
  });
});
