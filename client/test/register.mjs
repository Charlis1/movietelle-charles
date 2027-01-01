// Lets `node --test` run client modules, using the tsx that the server
// workspace already installs.
import Module, { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const clientDir = fileURLToPath(new URL("..", import.meta.url));

process.env.TSX_TSCONFIG_PATH ??= fileURLToPath(
  new URL("../tsconfig.json", import.meta.url),
);

// Two imports only resolve inside the Next.js bundler: the `server-only`
// marker, and `next/*` from hoisted packages, since `next` itself is installed
// in client/node_modules.
const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  const target =
    request === "server-only"
      ? "next/dist/compiled/server-only/empty.js"
      : request;
  return resolveFilename.call(
    this,
    target,
    parent,
    isMain,
    target.startsWith("next/") ? { paths: [clientDir] } : options,
  );
};

const serverRequire = createRequire(
  new URL("../../server/package.json", import.meta.url),
);
await import(pathToFileURL(serverRequire.resolve("tsx")).href);
