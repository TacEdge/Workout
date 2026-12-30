/**
 * A Convex deployment on this computer, for development and the browser tests. No account, no
 * network, nothing kept.
 *
 * It runs the real functions in `convex/` (through convex-test) and speaks Convex's own sync
 * protocol, so the browser uses the same client library and the same built app as in production.
 * It also serves `dist/` the way the hosted deployment does. The `/__test` routes set the clock and
 * break the connection on purpose. None of this is ever deployed.
 */
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, join, normalize } from "node:path";
import { convexTest } from "convex-test";
import { ConvexError, convexToJson, jsonToConvex, type JSONValue, type Value } from "convex/values";
import { makeFunctionReference } from "convex/server";
import { WebSocket, WebSocketServer } from "ws";
import schema from "../convex/schema";
import { EXAMPLE } from "./example";

const modules: Record<string, () => Promise<Record<string, unknown>>> = {
  "../convex/_generated/api.js": () => import("../convex/_generated/api.js"),
  "../convex/_generated/server.js": () => import("../convex/_generated/server.js"),
  "../convex/family.ts": () => import("../convex/family"),
  "../convex/activities.ts": () => import("../convex/activities"),
  "../convex/pictures.ts": () => import("../convex/pictures"),
  "../convex/setup.ts": () => import("../convex/setup"),
};

/** The parts of Convex's sync protocol this app uses (convex/src/browser/sync/protocol.ts). */
type AddQuery = { type: "Add"; queryId: number; udfPath: string; args: JSONValue[] };
type MutationRequest = { type: "Mutation"; requestId: number; udfPath: string; args: JSONValue[] };
type ClientMessage =
  | { type: "Connect"; sessionId: string }
  | { type: "Authenticate"; baseVersion: number }
  | { type: "ModifyQuerySet"; newVersion: number; modifications: (AddQuery | { type: "Remove"; queryId: number })[] }
  | { type: "Event" }
  | MutationRequest;

type Kind = "query" | "mutation";
type Network = "ok" | "down" | "lose-replies";
type Reply = { type: "MutationResponse"; requestId: number; logLines: string[]; success: boolean; result: unknown; ts?: string; errorData?: unknown };

const realNow = Date.now.bind(Date);
let clockOffset = 0;
Date.now = () => realNow() + clockOffset;

const makeBackend = () => convexTest(schema, modules);
let backend = makeBackend();
let network: Network = "ok";
/** Commit timestamps only ever rise, across resets too, as a real deployment's do. */
let ts = BigInt(realNow()) * 1000n;

const encodeTs = (value: bigint): string => {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64LE(value);
  return bytes.toString("base64");
};

const udfName = (path: string): string => path.replace(".js:", ":");

const isPublic = async (path: string): Promise<boolean> => {
  const [module = "", name = "default"] = udfName(path).split(":");
  const load = modules[`../convex/${module}.ts`];
  const fn = load ? ((await load())[name] as { isPublic?: boolean } | undefined) : undefined;
  return fn?.isPublic === true;
};

const run = async (kind: Kind, path: string, args: JSONValue, internal = false): Promise<JSONValue> => {
  if (!internal && !(await isPublic(path))) throw new Error(`Could not find public function for '${path}'.`);
  const value = jsonToConvex(args) as Record<string, Value>;
  const name = udfName(path);
  const result =
    kind === "query"
      ? await backend.query(makeFunctionReference<"query">(name), value)
      : await backend.mutation(makeFunctionReference<"mutation">(name), value);
  return convexToJson((result ?? null) as Value);
};

const failure = (error: unknown): { message: string; data?: JSONValue } => {
  if (error instanceof ConvexError) {
    const data = typeof error.data === "string" ? (JSON.parse(error.data) as Value) : (error.data as Value);
    return { message: "Uncaught ConvexError", data: convexToJson(data) };
  }
  // A real production deployment hides the details of an unexpected error, so this does too.
  console.error(error);
  return { message: "Server Error" };
};

/** Replies already given, by the phone's session: a mutation resent after a lost reply is not run twice. */
let replies = new Map<string, Map<number, Reply>>();

class Session {
  private id = "";
  private queries = new Map<number, AddQuery>();
  private last = new Map<number, string>();
  private version = { querySet: 0, identity: 0, ts: 0n };
  private work: Promise<void> = Promise.resolve();

  constructor(private readonly socket: WebSocket) {
    socket.on("message", (raw) => this.queue(() => this.receive(JSON.parse(String(raw)) as ClientMessage)));
  }

  queue(job: () => Promise<void>): void {
    this.work = this.work.then(job).catch((error: unknown) => {
      console.error(error);
      this.socket.close();
    });
  }

  private send(message: unknown): void {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private async receive(message: ClientMessage): Promise<void> {
    if (message.type === "Connect") {
      this.id = message.sessionId;
      return;
    }
    if (message.type === "Authenticate") {
      await this.transition({ identity: message.baseVersion + 1 });
      return;
    }
    if (message.type === "ModifyQuerySet") {
      for (const change of message.modifications) {
        if (change.type === "Add") this.queries.set(change.queryId, change);
        else {
          this.queries.delete(change.queryId);
          this.last.delete(change.queryId);
        }
      }
      await this.transition({ querySet: message.newVersion });
      return;
    }
    if (message.type === "Mutation") await this.mutate(message);
  }

  private async mutate(message: MutationRequest): Promise<void> {
    const mine = replies.get(this.id) ?? new Map<number, Reply>();
    replies.set(this.id, mine);
    let reply = mine.get(message.requestId);
    if (!reply) {
      try {
        const result = await run("mutation", message.udfPath, message.args[0] ?? {});
        ts += 1n;
        reply = { type: "MutationResponse", requestId: message.requestId, success: true, result, ts: encodeTs(ts), logLines: [] };
      } catch (error) {
        const { message: text, data } = failure(error);
        reply = { type: "MutationResponse", requestId: message.requestId, success: false, result: text, logLines: [], errorData: data };
      }
      mine.set(message.requestId, reply);
      if (network === "lose-replies") {
        // Saved, but the signal goes before the phone hears about it.
        setNetwork("down");
        return;
      }
    }
    this.send(reply);
    for (const session of sessions) session.queue(() => session.transition({}));
  }

  async transition(next: { querySet?: number; identity?: number }): Promise<void> {
    const modifications: unknown[] = [];
    for (const [queryId, query] of this.queries) {
      try {
        const value = await run("query", query.udfPath, query.args[0] ?? {});
        const text = JSON.stringify(value);
        if (this.last.get(queryId) === text) continue;
        this.last.set(queryId, text);
        modifications.push({ type: "QueryUpdated", queryId, value, logLines: [], journal: null });
      } catch (error) {
        const { message, data } = failure(error);
        this.last.delete(queryId);
        modifications.push({ type: "QueryFailed", queryId, errorMessage: message, errorData: data, logLines: [], journal: null });
      }
    }
    const start = { ...this.version };
    this.version = {
      querySet: next.querySet ?? start.querySet,
      identity: next.identity ?? start.identity,
      ts: start.ts > ts ? start.ts : ts,
    };
    const wire = (v: typeof start) => ({ querySet: v.querySet, identity: v.identity, ts: encodeTs(v.ts) });
    this.send({ type: "Transition", startVersion: wire(start), endVersion: wire(this.version), modifications });
  }

  ping(): void {
    this.send({ type: "Ping" });
  }

  cut(): void {
    this.socket.terminate();
  }
}

const sessions = new Set<Session>();
setInterval(() => sessions.forEach((s) => s.ping()), 10_000).unref();

const setNetwork = (next: Network): void => {
  network = next;
  if (next === "down") sessions.forEach((s) => s.cut());
};

const refresh = (): void => sessions.forEach((s) => s.queue(() => s.transition({})));

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8",
};

/** Above 1, `dist/` is served as if a later version had been released: a new service worker and a new page. */
let release = 1;
const asReleased = (file: string): string => {
  const text = readFileSync(file, "utf8");
  return file.endsWith("sw.js")
    ? text.replace(/(index\.html",\s*"?revision"?:\s*")/, `$1${release}`)
    : text.replace("</head>", `<meta name="release" content="${release}"></head>`);
};

const serveFile = (path: string, response: ServerResponse): void => {
  const root = join(import.meta.dirname, "..", process.env.DIST ?? "dist");
  let file = join(root, normalize(path));
  if (!file.startsWith(root)) file = root;
  if (!existsSync(file) || statSync(file).isDirectory()) {
    if (extname(path)) {
      response.writeHead(404).end("Not Found");
      return;
    }
    file = join(root, "index.html");
  }
  if (!existsSync(file)) {
    response.writeHead(503).end("Run npm run build first.");
    return;
  }
  response.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-cache" });
  if (release > 1 && /(sw\.js|index\.html)$/.test(file)) response.end(asReleased(file));
  else createReadStream(file).pipe(response);
};

const readJson = async (request: IncomingMessage): Promise<Record<string, unknown>> => {
  let body = "";
  for await (const chunk of request) body += String(chunk);
  return body ? (JSON.parse(body) as Record<string, unknown>) : {};
};

const setClock = (now: unknown): void => {
  if (typeof now === "string") clockOffset = Date.parse(now) - realNow();
};

const reset = async (config: Record<string, unknown> = {}): Promise<void> => {
  backend = makeBackend();
  replies = new Map();
  network = "ok";
  release = 1;
  await run("mutation", "setup:configure", { ...EXAMPLE, ...config } as JSONValue, true);
  refresh();
};

export const startLocalConvex = async (port: number): Promise<() => Promise<void>> => {
  await reset();
  const server = createServer((request, response) => {
    void (async () => {
      const url = new URL(request.url ?? "/", "http://localhost");
      if (request.method === "POST" && url.pathname.startsWith("/__test/")) {
        const body = await readJson(request);
        const action = url.pathname.slice("/__test/".length);
        let result: unknown = null;
        if (action === "reset") {
          setClock(body.now);
          await reset(body.config as Record<string, unknown> | undefined);
        } else if (action === "clock") {
          setClock(body.now);
        } else if (action === "network") {
          setNetwork(body.mode as Network);
        } else if (action === "release") {
          release += 1;
        } else if (action === "run") {
          result = await run(body.kind as Kind, String(body.path), (body.args ?? {}) as JSONValue, true);
          refresh();
        } else {
          response.writeHead(404).end();
          return;
        }
        response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(result));
        return;
      }
      serveFile(decodeURIComponent(url.pathname), response);
    })().catch((error: unknown) => {
      response.writeHead(500, { "Content-Type": "application/json" }).end(JSON.stringify({ error: String(error) }));
    });
  });

  const sockets = new WebSocketServer({ noServer: true });
  server.on("upgrade", (request, socket, head) => {
    if (network === "down" || !/^\/api\/[^/]+\/sync$/.test(request.url ?? "")) {
      socket.destroy();
      return;
    }
    sockets.handleUpgrade(request, socket, head, (ws) => {
      const session = new Session(ws);
      sessions.add(session);
      ws.on("close", () => sessions.delete(session));
      ws.on("error", () => sessions.delete(session));
    });
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  return async () => {
    sessions.forEach((s) => s.cut());
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  };
};

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  const port = Number(process.env.PORT ?? 3210);
  if (process.env.NOW) setClock(process.env.NOW);
  await startLocalConvex(port);
  console.log(`Local Convex on http://127.0.0.1:${port}`);
  console.log(`Family link for the example family: http://localhost:5173/#join=${EXAMPLE.code.replace(/-/g, "")}`);
}
