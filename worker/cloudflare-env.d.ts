declare module 'cloudflare:workers' {
  export interface SqlStorageCursor {
    toArray(): Array<Record<string, unknown>>;
    one(): Record<string, unknown>;
  }

  export interface SqlStorage {
    exec(query: string, ...bindings: unknown[]): SqlStorageCursor;
  }

  export interface DurableObjectStorage {
    sql: SqlStorage;
    transactionSync<T>(closure: () => T): T;
  }

  export interface DurableObjectState {
    storage: DurableObjectStorage;
  }

  export class DurableObject<Env = unknown> {
    protected ctx: DurableObjectState;
    protected env: Env;
    constructor(ctx: DurableObjectState, env: Env);
  }
}

declare module 'cloudflare:node' {
  export function httpServerHandler(options: { port: number }): {
    fetch(request: Request, env?: unknown, ctx?: unknown): Promise<Response>;
  };
}
