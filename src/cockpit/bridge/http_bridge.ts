// Opt-in loopback HTTP bridge (127.0.0.1 + per-process bearer token).
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as http from "node:http";
import * as path from "node:path";

import {
  probeEnvironmentCapabilitiesAsync,
  type ExecutorCapability,
} from "../../jobs/capabilities";
import type { JobManager } from "../../jobs/jobs";
import { PACKAGE_ID, PLUGIN_ROOT, SERVER_VERSION } from "../../shared/constants";
import { resetUnifiedSettings } from "../../shared/settings";
import { safeRealpath } from "../../shared/utils";
import { dismissAttention } from "../../wake/attention";
import { ContextMonitor } from "../context_monitor";
import { syncAllSidebarTitles } from "../sidebar_title";
import { asInt, asString, isDict } from "./shared";
import { buildCockpitState } from "./state_builder";
import type { BuildCockpitStateOptions, Dict } from "./types";

const MAX_ACTION_BODY_BYTES = 64 * 1024;
const WIDGET_RELATIVE_PATH = ["dist", "ui", "cockpit-widget.js"];
const MIN_TOKEN_LENGTH = 32;
export interface CockpitApiConfig {
  enabled: boolean;
  port: number;
  allow_null_origin: boolean;
}

export interface CockpitBridgeOptions {
  jobManager?: JobManager;
  contextMonitor?: ContextMonitor;
  stateDir?: string;
  pluginRoot?: string;
  env?: Record<string, string | undefined>;
}

export interface CockpitApiRuntimeInfo {
  url: string;
  port: number;
  token: string;
  pid: number;
  started_at: string;
}

export function readConfig(stateDir: string): Dict {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(stateDir, "config.json"), "utf8"));
    return isDict(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function validPort(value: unknown): number | null {
  if (typeof value === "boolean" || value === null || value === undefined) {
    return null;
  }
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) {
    return null;
  }
  const port = Number.parseInt(text, 10);
  return port >= 1024 && port <= 65_535 ? port : null;
}

/** Resolve opt-in bridge configuration without opening any socket. */
export function resolveCockpitApiConfig(
  stateDir: string,
  env: Record<string, string | undefined> = process.env,
): CockpitApiConfig {
  const config = readConfig(stateDir);
  const api = isDict(config.cockpit_api) ? config.cockpit_api : {};
  const enabled = env.GEMINIRON_COCKPIT_API === "1" || api.enabled === true;
  const envPort = validPort(env.GEMINIRON_COCKPIT_PORT);
  const configPort = validPort(api.port);
  return {
    enabled,
    port: envPort ?? configPort ?? 0,
    allow_null_origin: api.allow_null_origin === true,
  };
}

export function bearerToken(header: string | undefined): string | null {
  if (!header) {
    return null;
  }
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export function tokensEqual(expected: string, received: string | null): boolean {
  // Refuse to compare against a missing/undersized runtime token: an empty
  // expected value must never authenticate a request.
  if (received === null || expected.length < MIN_TOKEN_LENGTH) {
    return false;
  }
  const left = Buffer.from(expected, "utf8");
  const right = Buffer.from(received, "utf8");
  if (left.length !== right.length) {
    return false;
  }
  return crypto.timingSafeEqual(left, right);
}

export function originAllowed(origin: string | undefined, allowNull: boolean): boolean {
  if (!origin) {
    return false;
  }
  if (origin === "null") {
    return allowNull;
  }
  return /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(origin);
}

class BodyTooLargeError extends Error {}
class InvalidJsonError extends Error {}

export function readJsonBody(req: http.IncomingMessage): Promise<Dict> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    const fail = (error: Error): void => {
      if (settled) {
        return;
      }
      settled = true;
      reject(error);
    };
    req.on("data", (chunk: Buffer | string) => {
      if (settled) {
        return;
      }
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buffer.length;
      if (size > MAX_ACTION_BODY_BYTES) {
        fail(new BodyTooLargeError("Request body exceeds 64 KB."));
        req.resume();
        return;
      }
      chunks.push(buffer);
    });
    req.on("end", () => {
      if (settled) {
        return;
      }
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) {
        settled = true;
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!isDict(parsed)) {
          throw new Error("JSON body must be an object.");
        }
        settled = true;
        resolve(parsed);
      } catch {
        fail(new InvalidJsonError("Invalid JSON body."));
      }
    });
    req.on("error", (error) => fail(error));
  });
}

export class CockpitHttpBridge {
  readonly jobManager: JobManager;
  readonly contextMonitor: ContextMonitor;
  readonly stateDir: string;
  readonly pluginRoot: string;
  readonly env: Record<string, string | undefined>;
  readonly config: CockpitApiConfig;
  readonly apiFile: string;

  private server: http.Server | null = null;
  private token = "";
  private runtimeInfo: CockpitApiRuntimeInfo | null = null;
  private starting: Promise<CockpitApiRuntimeInfo | null> | null = null;

  constructor(
    managerOrOptions: JobManager | CockpitBridgeOptions,
    monitor?: ContextMonitor | null,
    options?: CockpitBridgeOptions,
  ) {
    let opts: CockpitBridgeOptions;
    let manager: JobManager | undefined;
    let contextMonitor: ContextMonitor | undefined;
    if (typeof (managerOrOptions as JobManager)?.getDashboardState === "function") {
      manager = managerOrOptions as JobManager;
      contextMonitor = monitor ?? undefined;
      opts = options ?? {};
    } else {
      opts = managerOrOptions as CockpitBridgeOptions;
      manager = opts.jobManager;
      contextMonitor = opts.contextMonitor;
    }
    if (!manager) {
      throw new Error("CockpitHttpBridge requires a JobManager.");
    }
    this.jobManager = manager;
    this.stateDir = safeRealpath(opts.stateDir ?? manager.stateDir);
    this.contextMonitor =
      contextMonitor ?? new ContextMonitor({ stateDir: this.stateDir });
    this.pluginRoot = path.resolve(opts.pluginRoot ?? manager.pluginRoot ?? PLUGIN_ROOT);
    this.env = opts.env ?? (process.env as Record<string, string | undefined>);
    this.config = resolveCockpitApiConfig(this.stateDir, this.env);
    this.apiFile = path.join(this.stateDir, "cockpit-api.json");
  }

  get enabled(): boolean {
    return this.config.enabled;
  }

  get info(): CockpitApiRuntimeInfo | null {
    return this.runtimeInfo;
  }

  /** Start only when opt-in is enabled; otherwise this is a no-op. */
  start(): Promise<CockpitApiRuntimeInfo | null> {
    if (!this.enabled) {
      return Promise.resolve(null);
    }
    if (this.runtimeInfo !== null) {
      return Promise.resolve(this.runtimeInfo);
    }
    if (this.starting !== null) {
      return this.starting;
    }
    this.starting = this.startEnabled();
    return this.starting;
  }

  private async startEnabled(): Promise<CockpitApiRuntimeInfo | null> {
    this.token = crypto.randomBytes(32).toString("hex");
    // A previous hard-killed process can leave a stale discovery file. Remove it
    // only when its PID is no longer alive; never touch a live bridge's record.
    try {
      const previous = JSON.parse(fs.readFileSync(this.apiFile, "utf8"));
      const pid = Number(previous?.pid);
      let alive = false;
      if (Number.isInteger(pid) && pid > 0) {
        try {
          process.kill(pid, 0);
          alive = true;
        } catch (error) {
          alive = (error as NodeJS.ErrnoException).code === "EPERM";
        }
      }
      if (!alive) {
        fs.unlinkSync(this.apiFile);
      }
    } catch {
      // No stale record, or it cannot be inspected; the atomic write follows.
    }
    const server = http.createServer((req, res) => {
      void this.handleRequest(req, res).catch((error: unknown) => {
        if (!res.headersSent) {
          this.sendJson(req, res, 500, {
            ok: false,
            error: error instanceof Error ? error.message : String(error),
          });
        } else {
          res.end();
        }
      });
    });
    this.server = server;

    try {
      await new Promise<void>((resolve, reject) => {
        const onError = (error: Error): void => {
          server.off("listening", onListening);
          reject(error);
        };
        const onListening = (): void => {
          server.off("error", onError);
          resolve();
        };
        server.once("error", onError);
        server.once("listening", onListening);
        server.listen(this.config.port, "127.0.0.1");
      });
      const address = server.address();
      if (address === null || typeof address === "string") {
        throw new Error("Cockpit bridge did not receive a TCP address.");
      }
      const runtime: CockpitApiRuntimeInfo = {
        url: `http://127.0.0.1:${address.port}`,
        port: address.port,
        token: this.token,
        pid: process.pid,
        started_at: new Date().toISOString(),
      };
      fs.mkdirSync(this.stateDir, { recursive: true });
      this.writeApiFile(runtime);
      this.runtimeInfo = runtime;
      return runtime;
    } catch (error) {
      this.server = null;
      try {
        server.close();
      } catch {
        // ignore
      }
      throw error;
    } finally {
      this.starting = null;
    }
  }

  private writeApiFile(runtime: CockpitApiRuntimeInfo): void {
    const tempPath = path.join(
      this.stateDir,
      `.cockpit-api.json.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString("hex")}.tmp`,
    );
    const payload =
      JSON.stringify(
        {
          url: runtime.url,
          port: runtime.port,
          token: runtime.token,
          pid: runtime.pid,
          started_at: runtime.started_at,
        },
        null,
        2,
      ) + "\n";
    try {
      fs.writeFileSync(tempPath, payload, { encoding: "utf8", mode: 0o600 });
      fs.renameSync(tempPath, this.apiFile);
      fs.chmodSync(this.apiFile, 0o600);
    } catch (error) {
      try {
        fs.unlinkSync(tempPath);
      } catch {
        // best effort
      }
      throw error;
    }
  }

  async stop(): Promise<void> {
    const server = this.server;
    this.server = null;
    this.runtimeInfo = null;
    this.starting = null;
    if (server !== null) {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections?.();
      });
    }
    try {
      const current = JSON.parse(fs.readFileSync(this.apiFile, "utf8"));
      if (
        isDict(current) &&
        (current.token === this.token || Number(current.pid) === process.pid)
      ) {
        fs.unlinkSync(this.apiFile);
      }
    } catch {
      // Missing or foreign file: leave it alone.
    }
  }

  private applyCors(req: http.IncomingMessage, res: http.ServerResponse): void {
    const origin = req.headers.origin;
    res.setHeader("Vary", "Origin");
    if (typeof origin === "string" && originAllowed(origin, this.config.allow_null_origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    }
  }

  private sendJson(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    status: number,
    body: Dict,
  ): void {
    if (res.headersSent) {
      res.end();
      return;
    }
    this.applyCors(req, res);
    const payload = JSON.stringify(body);
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Length", Buffer.byteLength(payload));
    res.end(payload);
  }

  private sendUnauthorized(req: http.IncomingMessage, res: http.ServerResponse): void {
    if (!res.headersSent) {
      res.setHeader("WWW-Authenticate", "Bearer");
    }
    this.sendJson(req, res, 401, { ok: false, error: "Unauthorized" });
  }

  private async handleRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    let url: URL;
    try {
      url = new URL(req.url ?? "/", "http://127.0.0.1");
    } catch {
      this.sendJson(req, res, 400, { ok: false, error: "Invalid URL" });
      return;
    }
    const pathname = url.pathname;
    const protectedPath = pathname.startsWith("/api/") || pathname === "/widget.js";
    // CORS preflights never carry credentials (the browser strips them), so they
    // must be answered before the bearer check or every cross-origin fetch from
    // a loopback page fails with a 401. The preflight only echoes an allowed
    // loopback origin and grants no data access.
    if (req.method === "OPTIONS" && protectedPath) {
      this.applyCors(req, res);
      res.statusCode = 204;
      res.end();
      return;
    }
    if (protectedPath && !tokensEqual(this.token, bearerToken(req.headers.authorization))) {
      this.sendUnauthorized(req, res);
      return;
    }

    if (pathname === "/widget.js" && req.method === "GET") {
      await this.serveWidget(req, res);
      return;
    }
    if (pathname === "/api/health" && req.method === "GET") {
      this.sendJson(req, res, 200, {
        ok: true,
        version: SERVER_VERSION,
        package_id: PACKAGE_ID,
      });
      return;
    }
    if (pathname === "/api/state" && req.method === "GET") {
      const state = buildCockpitState(this.jobManager, this.contextMonitor, {
        projectRoot: url.searchParams.get("project_root"),
        batchId: url.searchParams.get("batch_id"),
        window: url.searchParams.get("window"),
        conversationId: url.searchParams.get("conversation_id"),
        scope: url.searchParams.get("scope") === "project" ? "project" : "session",
        limit: validLimit(url.searchParams.get("limit")) ?? undefined,
      });
      this.sendJson(req, res, 200, state);
      return;
    }
    if (pathname === "/api/action" && req.method === "POST") {
      await this.handleAction(req, res);
      return;
    }
    this.sendJson(req, res, 404, { ok: false, error: "Not found" });
  }

  private async serveWidget(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    const widgetPath = path.join(this.pluginRoot, ...WIDGET_RELATIVE_PATH);
    try {
      const stat = fs.statSync(widgetPath);
      if (!stat.isFile()) {
        this.sendJson(req, res, 404, { ok: false, error: "Not found" });
        return;
      }
      const payload = await fs.promises.readFile(widgetPath);
      this.applyCors(req, res);
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Content-Length", payload.length);
      res.end(payload);
    } catch {
      this.sendJson(req, res, 404, { ok: false, error: "Not found" });
    }
  }

  private stateOptions(body: Dict): BuildCockpitStateOptions {
    return {
      projectRoot: body.project_root ?? body.projectRoot ?? null,
      batchId: body.batch_id ?? body.batchId ?? null,
      window: body.window ?? null,
      conversationId: body.conversation_id ?? body.conversationId ?? null,
      scope: body.scope === "project" ? "project" : "session",
      limit: validLimit(body.limit) ?? undefined,
      selectedJobId: body.selected_job_id ?? body.selectedJobId ?? null,
    };
  }

  private async handleAction(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    let body: Dict;
    try {
      body = await readJsonBody(req);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        this.sendJson(req, res, 413, { ok: false, error: error.message });
        return;
      }
      if (error instanceof InvalidJsonError) {
        this.sendJson(req, res, 400, { ok: false, error: error.message });
        return;
      }
      this.sendJson(req, res, 400, { ok: false, error: "Unable to read request body" });
      return;
    }

    const action = asString(body.action).trim();
    try {
      let result: Dict | string | null | ExecutorCapability[] = null;
      if (action === "set_granularity") {
        result = this.jobManager.setDelegationGranularity(asString(body.granularity));
      } else if (action === "cancel") {
        const jobId = asString(body.job_id);
        if (!jobId) {
          throw new Error("job_id is required for cancel.");
        }
        result = this.jobManager.manageJob("cancel", jobId);
      } else if (action === "get_details") {
        const jobId = asString(body.job_id);
        if (!jobId) {
          throw new Error("job_id is required for get_details.");
        }
        result = this.jobManager.getTaskDetails(jobId, {
          includeDiff: Boolean(body.include_diff ?? false),
          diffMaxLines: asInt(body.diff_max_lines, 250),
          logTailLines: asInt(body.log_tail_lines, 80),
        });
      } else if (
        action === "update_settings" ||
        action === "update_monitor_settings" ||
        action === "reset_settings"
      ) {
        if ("reset" in body && typeof body.reset !== "boolean") {
          throw new Error("reset must be a boolean.");
        }
        const wantsReset =
          action === "reset_settings" ||
          body.reset === true ||
          (isDict(body.settings) && body.settings.reset === true);
        if (!wantsReset && !isDict(body.settings)) {
          throw new Error("settings must be an object.");
        }
        if (wantsReset) {
          resetUnifiedSettings(this.jobManager.stateDir, {
            env: this.jobManager.environment(),
            pluginRoot: this.pluginRoot,
          });
          result = this.contextMonitor.loadSettings();
        } else {
          result = this.contextMonitor.updateSettings(body.settings);
        }
        // A sidebar-title toggle (or a reset that clears it) must take effect
        // immediately; pass the bridge's manager env, not bare process.env.
        if (wantsReset || (isDict(body.settings) && "sidebar_title_status" in body.settings)) {
          void syncAllSidebarTitles(this.jobManager.stateDir, {
            env: this.jobManager.environment(),
          }).catch(() => undefined);
        }
      } else if (action === "probe_executors") {
        const capabilities = await probeEnvironmentCapabilitiesAsync({
          forceRefresh: true,
          env: this.jobManager.environment(),
          stateDir: this.jobManager.stateDir,
          pluginRoot: this.jobManager.pluginRoot,
          defaultExecutor: this.jobManager.getDefaultExecutor(),
        });
        const executors = capabilities.executors ?? [];
        result = executors;
        const state = buildCockpitState(
          this.jobManager,
          this.contextMonitor,
          this.stateOptions(body),
        );
        state.executors = executors;
        state.capabilities = capabilities;
        this.sendJson(req, res, 200, {
          ok: true,
          action,
          result,
          executors: result,
          capabilities,
          state,
        });
        return;
      } else if (action === "dismiss_attention") {
        const jobId = asString(body.job_id ?? body.jobId);
        if (!jobId) {
          throw new Error("job_id is required for dismiss_attention.");
        }
        result = dismissAttention(this.jobManager.stateDir, {
          jobId,
          nodeId: asString(body.node_id ?? body.nodeId) || null,
          conversationId:
            asString(body.conversation_id ?? body.conversationId) ||
            this.jobManager.boundConversationId(),
          dismissedAt: this.jobManager.now(),
        });
      } else if (action === "refresh") {
        result = null;
      } else {
        this.sendJson(req, res, 400, {
          ok: false,
          error: `Unknown action: ${action || "(missing)"}`,
        });
        return;
      }
      const state = buildCockpitState(
        this.jobManager,
        this.contextMonitor,
        this.stateOptions(body),
      );
      this.sendJson(req, res, 200, {
        ok: true,
        action,
        ...(action === "update_settings" ||
        action === "update_monitor_settings" ||
        action === "reset_settings"
          ? {
              settings: state.settings,
              reset:
                action === "reset_settings" ||
                body.reset === true ||
                (isDict(body.settings) && body.settings.reset === true),
            }
          : {}),
        ...(action === "dismiss_attention" ? { dismissed: result } : {}),
        result,
        state,
      });
    } catch (error) {
      this.sendJson(req, res, 400, {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        _isError: true,
      });
    }
  }
}

export function validLimit(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return Math.max(1, Math.min(Math.trunc(parsed), 200));
}
