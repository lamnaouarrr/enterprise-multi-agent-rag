export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly expose: boolean;
  public readonly details: Readonly<Record<string, unknown>> | undefined;

  public constructor(options: {
    code: string;
    message: string;
    statusCode: number;
    expose?: boolean;
    details?: Readonly<Record<string, unknown>>;
  }) {
    super(options.message);
    this.name = "AppError";
    this.code = options.code;
    this.statusCode = options.statusCode;
    this.expose = options.expose ?? options.statusCode < 500;
    this.details = options.details;
  }
}
