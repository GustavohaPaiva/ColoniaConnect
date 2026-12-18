declare module "embedded-postgres" {
  export type EmbeddedQueryResult = {
    rows: Array<Record<string, unknown>>;
    rowCount: number | null;
  };
  export type EmbeddedClient = {
    connect(): Promise<void>;
    end(): Promise<void>;
    query(text: string, values?: readonly unknown[]): Promise<EmbeddedQueryResult>;
  };
  export default class EmbeddedPostgres {
    constructor(options?: {
      databaseDir?: string;
      port?: number;
      user?: string;
      password?: string;
      persistent?: boolean;
      onLog?: (message: string) => void;
      onError?: (message: unknown) => void;
    });
    initialise(): Promise<void>;
    start(): Promise<void>;
    stop(): Promise<void>;
    createDatabase(name: string): Promise<void>;
    getPgClient(database?: string): EmbeddedClient;
  }
}
