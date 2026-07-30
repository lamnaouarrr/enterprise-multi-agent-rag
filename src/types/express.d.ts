declare global {
  namespace Express {
    interface Request {
      requestId: string;
      tenantId?: string;
    }
  }
}

export {};
