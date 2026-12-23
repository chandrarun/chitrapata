import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import {
  AgentConfigUnavailableError,
  AgentDisabledError,
  AgentUnknownError,
} from '@chitrapata/intelligence';

export class HttpError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    res.status(400).json({
      statusCode: 400,
      message: 'Validation failed',
      error: err.flatten(),
    });
    return;
  }
  if (err instanceof AgentDisabledError) {
    res.status(403).json({
      statusCode: 403,
      message: err.message,
      code: err.code,
      agentId: err.agentId,
    });
    return;
  }
  if (err instanceof AgentUnknownError) {
    res.status(404).json({
      statusCode: 404,
      message: err.message,
      code: err.code,
      agentId: err.agentId,
    });
    return;
  }
  if (err instanceof AgentConfigUnavailableError) {
    res.status(503).json({
      statusCode: 503,
      message: err.message,
      code: err.code,
      agentId: err.agentId,
    });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.statusCode).json({ statusCode: err.statusCode, message: err.message });
    return;
  }
  console.error(err);
  res.status(500).json({ statusCode: 500, message: 'Internal server error' });
}
