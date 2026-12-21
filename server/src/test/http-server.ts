import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type express from "express";

export type HttpTestServer = {
  baseUrl: string;
  close: () => Promise<void>;
};

export async function createHttpTestServer(
  app: express.Express,
): Promise<HttpTestServer> {
  const server: Server = createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        });
      }),
  };
}
