import type { NextFunction, Request, RequestHandler, Response } from 'express';

/**
 * Wrap an async Express 4 route handler so rejected promises are forwarded to `next(err)`.
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
