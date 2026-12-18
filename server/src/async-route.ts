import type { Request, Response, RequestHandler } from "express";

type AsyncRouteHandler = (req: Request, res: Response) => Promise<unknown>;

export function asyncRoute(handler: AsyncRouteHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}
