import { AppError } from "../errors/app-error.js";

export function parseCliArguments(args: string[]): Map<string, string | true> {
  const parsed = new Map<string, string | true>();
  for (let index = 0; index < args.length; index += 1) {
    const token = args[index];
    if (!token?.startsWith("--")) {
      throw new AppError({
        code: "INVALID_CLI_ARGUMENTS",
        message: "CLI arguments must use --name value syntax",
        statusCode: 400
      });
    }
    const name = token.slice(2);
    const next = args[index + 1];
    if (!next || next.startsWith("--")) {
      parsed.set(name, true);
    } else {
      parsed.set(name, next);
      index += 1;
    }
  }
  return parsed;
}

export function stringArgument(
  args: Map<string, string | true>,
  name: string,
  required = false
): string | undefined {
  const value = args.get(name);
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }
  if (required) {
    throw new AppError({
      code: "INVALID_CLI_ARGUMENTS",
      message: `--${name} is required`,
      statusCode: 400
    });
  }
  return undefined;
}

export function integerArgument(
  args: Map<string, string | true>,
  name: string,
  fallback: number,
  maximum: number
): number {
  const value = args.get(name);
  if (value === undefined) {
    return fallback;
  }
  const parsed = typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new AppError({
      code: "INVALID_CLI_ARGUMENTS",
      message: `--${name} must be an integer between 1 and ${maximum}`,
      statusCode: 400
    });
  }
  return parsed;
}

export function flagArgument(args: Map<string, string | true>, name: string): boolean {
  return args.get(name) === true;
}

export function validateTenantId(value: string): string {
  if (!/^[A-Za-z0-9_.-]{1,100}$/.test(value)) {
    throw new AppError({
      code: "INVALID_TENANT_ID",
      message: "Tenant ID is invalid",
      statusCode: 400
    });
  }
  return value;
}

export function validateDocumentId(value: string | undefined): string | undefined {
  if (value && !/^[a-fA-F0-9]{24}$/.test(value)) {
    throw new AppError({
      code: "INVALID_DOCUMENT_ID",
      message: "Document ID is invalid",
      statusCode: 400
    });
  }
  return value;
}

export function reportCliError(error: unknown): void {
  const code = error instanceof AppError ? error.code : "OPERATION_FAILED";
  process.stderr.write(`${JSON.stringify({ status: "failed", code })}\n`);
  process.exitCode = 1;
}
