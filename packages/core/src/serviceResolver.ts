/**
 * ServiceResolver: route steps to external services (web, api, worker, cron).
 *
 * In a multi-service TaskForge deployment, agent steps may be tagged
 * with a `service` hint (via step env or tool config) that tells the
 * orchestrator which backend should execute the step. The resolver maps
 * a service name to a concrete dispatch strategy:
 *
 *   - **web**:  HTTP call to a web service endpoint
 *   - **api**:  HTTP call to a REST/GraphQL API service
 *   - **worker**: dispatch to a background worker queue (async)
 *   - **cron**:  schedule for the next cron tick
 *
 * Steps without a service hint run locally (default).
 */

import { ServiceError } from "./errors.js";

/** Service transport types the resolver knows about. */
export type ServiceTransport = "web" | "api" | "worker" | "cron" | "local";

/** A service endpoint descriptor. */
export interface ServiceEndpoint {
  /** Logical service name. */
  name: string;
  /** Transport type. */
  transport: ServiceTransport;
  /** URL for web/api transports. */
  url?: string;
  /** Queue name for worker transport. */
  queue?: string;
  /** Cron schedule expression (e.g. "every 5 min"). */
  schedule?: string;
  /** Optional auth token / credentials. */
  token?: string;
  /** Optional timeout in ms. */
  timeoutMs?: number;
}

/** Result of resolving a service for a step. */
export interface ServiceDispatch {
  /** The endpoint the step was routed to. */
  endpoint: ServiceEndpoint;
  /** The resolved transport type. */
  transport: ServiceTransport;
  /** Whether this dispatch is synchronous (await result) or async (fire-and-forget). */
  synchronous: boolean;
  /** Payload to send to the service. */
  payload: Record<string, unknown>;
  /** How to interpret the service response. */
  responsePath?: string;
}

/** Options for {@link ServiceResolver.resolve}. */
export interface ResolveOptions {
  /** The step id being resolved. */
  stepId: string;
  /** The step's run command. */
  run: string;
  /** The step's env (may contain service hints). */
  env?: Record<string, string>;
  /** Tool config for the step (may contain service hints). */
  toolConfig?: { name: string; config?: Record<string, unknown> };
  /** Context payload to deliver. */
  payload: Record<string, unknown>;
  /** Optional timeout override (ms). */
  timeoutMs?: number;
}

/**
 * ServiceResolver maps step definitions to concrete service endpoints.
 *
 * Service hints can be specified in multiple ways (checked in priority order):
 *   1. Step `env.TASKFORGE_SERVICE` (e.g. "web", "api", "worker", "cron")
 *   2. Tool config `config.service` field
 *   3. Tool config `config.endpoint` field (explicit URL)
 *
 * Steps with no hint resolve to the "local" transport (executed inline).
 */
export class ServiceResolver {
  private services: Map<string, ServiceEndpoint>;

  constructor(services: ServiceEndpoint[] = []) {
    this.services = new Map(services.map((s) => [s.name, s]));
  }

  /** Register or update a service endpoint. */
  register(service: ServiceEndpoint): void {
    this.services.set(service.name, service);
  }

  /** Get a registered service by name. */
  get(name: string): ServiceEndpoint | undefined {
    return this.services.get(name);
  }

  /** All registered services. */
  list(): ServiceEndpoint[] {
    return Array.from(this.services.values());
  }

  /** True if the given service name is registered. */
  has(name: string): boolean {
    return this.services.has(name);
  }

  /**
   * Resolve which service should handle a step.
   *
   * Priority:
   *   1. TASKFORGE_SERVICE env var
   *   2. tool config `service` field
   *   3. tool config `endpoint` URL (auto-detected transport)
   *   4. "local" (no external service)
   *
   * @throws {ServiceError} if a service hint is present but unregistered.
   */
  resolve(opts: ResolveOptions): ServiceDispatch {
    const serviceName =
      opts.env?.TASKFORGE_SERVICE ?? opts.toolConfig?.config?.service;

    if (serviceName && typeof serviceName === "string") {
      const endpoint = this.services.get(serviceName);
      if (!endpoint) {
        throw new ServiceError(
          serviceName,
          `Step '${opts.stepId}' references service '${serviceName}' but it is not registered`,
        );
      }
      return this.buildDispatch(endpoint, opts);
    }

    // Check for explicit endpoint URL in tool config.
    const explicitUrl = opts.toolConfig?.config?.endpoint;
    if (explicitUrl && typeof explicitUrl === "string") {
      const endpoint: ServiceEndpoint = {
        name: "inline",
        transport: "api",
        url: explicitUrl,
        timeoutMs: opts.timeoutMs,
      };
      return this.buildDispatch(endpoint, opts);
    }

    // Default: local transport.
    return {
      endpoint: { name: "local", transport: "local" },
      transport: "local",
      synchronous: true,
      payload: opts.payload,
    };
  }

  /** Build a dispatch descriptor from an endpoint. */
  private buildDispatch(
    endpoint: ServiceEndpoint,
    opts: ResolveOptions,
  ): ServiceDispatch {
    const timeoutMs = opts.timeoutMs ?? endpoint.timeoutMs ?? 30_000;

    switch (endpoint.transport) {
      case "web":
      case "api":
        return {
          endpoint,
          transport: endpoint.transport,
          synchronous: true,
          payload: {
            ...opts.payload,
            url: endpoint.url,
            method: opts.toolConfig?.config?.method ?? "GET",
            headers: opts.toolConfig?.config?.headers ?? {},
            timeoutMs,
          },
        };
      case "worker":
        return {
          endpoint,
          transport: "worker",
          synchronous: false,
          payload: {
            ...opts.payload,
            queue: endpoint.queue,
            jobId: opts.stepId,
            timeoutMs,
          },
        };
      case "cron":
        return {
          endpoint,
          transport: "cron",
          synchronous: false,
          payload: {
            ...opts.payload,
            schedule: endpoint.schedule,
            jobId: opts.stepId,
          },
        };
      case "local":
        return {
          endpoint,
          transport: "local",
          synchronous: true,
          payload: opts.payload,
        };
      default:
        throw new ServiceError(
          endpoint.name,
          `Unknown transport type: ${String(endpoint.transport)}`,
        );
    }
  }

  /**
   * Check if a step's run target matches a registered external tool
   * (i.e. it should be dispatched to a service rather than the local shell).
   */
  isExternalTool(toolName: string): boolean {
    return this.services.has(toolName);
  }
}
