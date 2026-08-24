/**
 * ContextStore: per-run context (state) sharing between steps.
 *
 * Each agent run gets its own ContextStore. Steps read and write
 * key-value state, and later steps can access earlier step outputs.
 * The store is namespaced by step id, so a step's context is isolated
 * from other steps unless explicitly shared.
 *
 * State is serialized deterministically for trace reproducibility.
 */

import { ContextError } from "./errors.js";

/** A snapshot of context state at a point in time. */
export interface ContextSnapshot {
  /** ISO timestamp of the snapshot. */
  timestamp: string;
  /** Map of key → value (JSON-serializable). */
  values: Record<string, unknown>;
}

/** Options for {@link ContextStore.set}. */
export interface SetOptions {
  /** If true, only set if the key doesn't exist (no clobber). Default false. */
  createOnly?: boolean;
  /** If true, skip validation of the value. Default false. */
  skipValidation?: boolean;
}

/** A namespace-scoped key for context entries. */
export interface ScopedKey {
  /** The step id this key belongs to (or "__global__" for shared state). */
  scope: string;
  /** The key within the scope. */
  key: string;
}

/**
 * ContextStore provides per-run, per-step state sharing.
 *
 * - `set(key, value)` / `get(key)` — global (run-level) state.
 * - `setStep(stepId, key, value)` / `getStep(stepId, key)` — step-scoped state.
 * - `snapshot()` — capture a serializable snapshot for trace output.
 * - `restore(snapshot)` — restore from a snapshot.
 *
 * All values must be JSON-serializable (the store rejects functions,
 * symbols, and other non-serializable types during validation in
 * strict mode).
 */
export class ContextStore {
  private data: Map<string, unknown> = new Map();
  private stepData: Map<string, Map<string, unknown>> = new Map();
  private snapshots: ContextSnapshot[] = [];
  private readonly _runId: string;
  private readonly strict: boolean;

  constructor(opts: { runId?: string; strict?: boolean } = {}) {
    this._runId = opts.runId ?? `ctx-${Date.now().toString(36)}`;
    this.strict = opts.strict ?? true;
  }

  /** The run id this store belongs to. */
  get runId(): string {
    return this._runId;
  }

  /** All global keys. */
  get keys(): string[] {
    return Array.from(this.data.keys());
  }

  /** All step ids that have stored data. */
  get stepKeys(): string[] {
    return Array.from(this.stepData.keys());
  }

  /** Number of global entries. */
  get size(): number {
    return this.data.size;
  }

  /**
   * Set a global (run-level) context value.
   *
   * @throws {ContextError} if the value is not JSON-serializable in strict mode.
   */
  set(key: string, value: unknown, opts: SetOptions = {}): void {
    if (!opts.skipValidation && this.strict) {
      this.validateSerializable(value, key);
    }
    if (opts.createOnly && this.data.has(key)) return;
    this.data.set(key, value);
  }

  /**
   * Get a global context value.
   * Returns `undefined` if not set.
   */
  get<T = unknown>(key: string): T | undefined {
    return this.data.get(key) as T | undefined;
  }

  /**
   * Get a value or throw if missing.
   *
   * @throws {ContextError} if the key is not found.
   */
  require<T = unknown>(key: string): T {
    if (!this.data.has(key)) {
      throw new ContextError(`Context key '${key}' not found`);
    }
    return this.data.get(key) as T;
  }

  /** Check if a global key exists. */
  has(key: string): boolean {
    return this.data.has(key);
  }

  /** Delete a global key. Returns true if it existed. */
  delete(key: string): boolean {
    return this.data.delete(key);
  }

  /** Clear all global state. */
  clear(): void {
    this.data.clear();
    this.stepData.clear();
    this.snapshots = [];
  }

  /**
   * Set a step-scoped value.
   */
  setStep(stepId: string, key: string, value: unknown, opts: SetOptions = {}): void {
    if (!opts.skipValidation && this.strict) {
      this.validateSerializable(value, `step:${stepId}.${key}`);
    }
    let store = this.stepData.get(stepId);
    if (!store) {
      store = new Map();
      this.stepData.set(stepId, store);
    }
    if (opts.createOnly && store.has(key)) return;
    store.set(key, value);
  }

  /**
   * Get a step-scoped value.
   */
  getStep<T = unknown>(stepId: string, key: string): T | undefined {
    const store = this.stepData.get(stepId);
    if (!store) return undefined;
    return store.get(key) as T | undefined;
  }

  /**
   * Get all step-scoped data for a step as a plain object.
   */
  getStepAll(stepId: string): Record<string, unknown> {
    const store = this.stepData.get(stepId);
    if (!store) return {};
    return Object.fromEntries(store);
  }

  /** Check if a step-scoped key exists. */
  hasStep(stepId: string, key: string): boolean {
    const store = this.stepData.get(stepId);
    return store ? store.has(key) : false;
  }

  /** Delete a step-scoped value. */
  deleteStep(stepId: string, key: string): boolean {
    const store = this.stepData.get(stepId);
    return store ? store.delete(key) : false;
  }

  /**
   * Capture a serializable snapshot of all state (global + all steps).
   * Snapshots are stored internally and can be used for trace output.
   */
  snapshot(label?: string): ContextSnapshot & { label?: string; runId: string } {
    const snap: ContextSnapshot & { label?: string; runId: string } = {
      runId: this.runId,
      timestamp: new Date().toISOString(),
      values: {},
    };
    if (label) snap.label = label;

    for (const [k, v] of this.data) {
      snap.values[k] = this.deepCopy(v);
    }
    for (const [stepId, store] of this.stepData) {
      const stepObj: Record<string, unknown> = {};
      for (const [k, v] of store) {
        stepObj[k] = this.deepCopy(v);
      }
      snap.values[`__step:${stepId}`] = stepObj;
    }

    this.snapshots.push(snap);
    return snap;
  }

  /** All snapshots taken so far. */
  get allSnapshots(): ContextSnapshot[] {
    return [...this.snapshots];
  }

  /**
   * Restore state from a snapshot (replaces all current state).
   */
  restore(snap: ContextSnapshot): void {
    this.clear();
    for (const [k, v] of Object.entries(snap.values)) {
      if (k.startsWith("__step:")) {
        const stepId = k.slice(7);
        const store = new Map<string, unknown>();
        for (const [sk, sv] of Object.entries(v as Record<string, unknown>)) {
          store.set(sk, sv);
        }
        this.stepData.set(stepId, store);
      } else {
        this.data.set(k, v);
      }
    }
  }

  /** Validate that a value is JSON-serializable (for trace determinism). */
  private validateSerializable(value: unknown, path: string): void {
    const seen = new WeakSet();
    if (!this.isSerializable(value, seen)) {
      throw new ContextError(
        `Context value for '${path}' is not JSON-serializable`,
        { type: typeof value },
      );
    }
  }

  /** Recursively check serializability. */
  private isSerializable(value: unknown, seen: WeakSet<object>): boolean {
    if (value === null || value === undefined) return true;
    const t = typeof value;
    if (t === "string" || t === "number" || t === "boolean") return true;
    if (t === "function" || t === "symbol" || t === "bigint") return false;
    if (t === "object") {
      if (seen.has(value as object)) return false; // circular ref
      seen.add(value as object);
      if (Array.isArray(value)) {
        return value.every((v) => this.isSerializable(v, seen));
      }
      return Object.values(value).every((v) => this.isSerializable(v, seen));
    }
    return true;
  }

  /** Deep copy a JSON-serializable value. */
  private deepCopy<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
  }

  /**
   * Get a scoped key for use with the store.
   * Convenience for building keys that won't collide.
   */
  static scoped(scope: string, key: string): string {
    return `${scope}.${key}`;
  }
}
