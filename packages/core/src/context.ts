import type {
  ContextData,
  ContextSnapshot,
} from "./types";
import { v4 as uuidv4 } from "uuid";

/**
 * Per-run context and shared state manager.
 *
 * A `Context` instance is created per agent run. It holds:
 *   - the triggering event payload
 *   - mutable per-step data (written by tool results, read by subsequent steps)
 *   - a snapshot log for trace replay
 *
 * Concurrent PR runs each get their own `Context`, so there is no shared
 * mutable state between runs.
 */
export class Context {
  private readonly _id: string;
  private readonly _event: Record<string, unknown>;
  private readonly _data: ContextData = {};
  private readonly _snapshots: ContextSnapshot[] = [];
  private _version = 0;

  constructor(event: Record<string, unknown>) {
    this._id = uuidv4();
    this._event = { ...event };
    this._snapshots.push(this.snapshot("init"));
  }

  get id(): string {
    return this._id;
  }

  get event(): Record<string, unknown> {
    return { ...this._event };
  }

  /** Read a value by dotted path, e.g. "pr.number". Returns undefined if missing. */
  get(path: string): unknown {
    return getPath(this._data, path);
  }

  /** Write a value by dotted path. Mutates context and records a snapshot. */
  set(path: string, value: unknown): void {
    setPath(this._data, path, value);
    this._version++;
    this._snapshots.push(this.snapshot("update"));
  }

  /** Merge an object of key/value pairs into the root context. */
  merge(data: ContextData): void {
    for (const [key, value] of Object.entries(data)) {
      setPath(this._data, key, value);
    }
    this._version++;
    this._snapshots.push(this.snapshot("merge"));
  }

  /** Deep-clone the current context data for isolation. */
  get data(): ContextData {
    return structuredClone(this._data);
  }

  /** Deep-clone the event payload. */
  get eventData(): Record<string, unknown> {
    return structuredClone(this._event);
  }

  get version(): number {
    return this._version;
  }

  snapshot(reason: string): ContextSnapshot {
    return {
      id: uuidv4(),
      event: structuredClone(this._event),
      data: structuredClone(this._data),
      createdAt: new Date().toISOString(),
    };
  }

  /** Full history of context snapshots for trace/replay. */
  get history(): ContextSnapshot[] {
    return [...this._snapshots];
  }

  /** Export a portable snapshot of the current state. */
  export(): { id: string; event: unknown; data: ContextData; version: number } {
    return {
      id: this._id,
      event: this.eventData,
      data: this.data,
      version: this._version,
    };
  }
}

// ---------------------------------------------------------------------------
// Path helpers (simple dotted-path traversal with immutability safety)
// ---------------------------------------------------------------------------

function getPath(obj: unknown, path: string): unknown {
  if (path === "") return obj;
  const parts = path.split(".");
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur === null || typeof cur !== "object" || !cur) return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

function setPath(obj: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split(".");
  let cur: Record<string, unknown> = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i]!;
    const existing = cur[key];
    if (existing === null || typeof existing !== "object") {
      cur[key] = {};
      cur = cur[key] as Record<string, unknown>;
    } else {
      cur = existing as Record<string, unknown>;
    }
  }
  cur[parts[parts.length - 1]!] = value;
}
