import { Injectable, Logger, OnModuleDestroy, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import {
  isPerfTelemetryEnabled,
  recordSqlQueryPerf,
  recordSqlTransactionPerf,
} from '../common/perf-telemetry';
import { BOARDS_TABLE_STATEMENTS } from './boards.schema';
import { QUESTS_TABLE_STATEMENTS } from '../quests/quests.schema';
import { ARTIFACTS_TABLE_STATEMENTS } from '../artifacts/artifacts.schema';

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private pool: Pool | null = null;
  private available = false;

  get isAvailable(): boolean {
    return this.available && this.pool !== null;
  }

  async onModuleInit(): Promise<void> {
    const connectionString =
      process.env.DATABASE_URL ||
      'postgresql://lemon:lemon_dev_password@127.0.0.1:5446/lemon_boards_db';
    try {
      this.pool = new Pool({
        connectionString,
        max: 12,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 8_000,
        statement_timeout: 30_000,
      });
      this.pool.on('error', (err) => {
        this.logger.error(`Unexpected PostgreSQL pool idle client error: ${err.message}`);
      });
      await this.pool.query('SELECT 1');
      await this.withTransaction(async (client) => {
        for (const statement of BOARDS_TABLE_STATEMENTS) {
          await client.query(statement);
        }
        for (const statement of QUESTS_TABLE_STATEMENTS) {
          await client.query(statement);
        }
        for (const statement of ARTIFACTS_TABLE_STATEMENTS) {
          await client.query(statement);
        }
      });
      this.available = true;
      this.logger.log('PostgreSQL connected; lemon-boards schema verified.');
    } catch (err) {
      this.available = false;
      if (this.pool) {
        await this.pool.end().catch(() => {});
        this.pool = null;
      }
      this.logger.error(
        `PostgreSQL unavailable (${err instanceof Error ? err.message : String(err)}). API will answer 503 until the DB is reachable.`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) {
      await this.pool.end().catch(() => {});
      this.pool = null;
      this.available = false;
    }
  }

  ensureAvailable(): void {
    if (!this.isAvailable) {
      throw new ServiceUnavailableException('Lemon Boards database is unavailable');
    }
  }

  async query<T extends QueryResultRow = any>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    if (!this.pool) {
      throw new ServiceUnavailableException('Database pool is not initialized');
    }
    if (!isPerfTelemetryEnabled()) {
      return this.pool.query<T>(sql, params);
    }
    const startedAt = performance.now();
    try {
      return await this.pool.query<T>(sql, params);
    } finally {
      recordSqlQueryPerf(sql, performance.now() - startedAt);
    }
  }

  async withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    if (!this.pool) {
      throw new ServiceUnavailableException('Database pool is not initialized');
    }
    const perfOn = isPerfTelemetryEnabled();
    const client = await this.pool.connect();
    try {
      if (perfOn) recordSqlTransactionPerf();
      await client.query('BEGIN');
      const targetClient = perfOn ? this.instrumentClient(client) : client;
      const result = await fn(targetClient);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  private instrumentClient(client: PoolClient): PoolClient {
    return new Proxy(client, {
      get(target, prop, receiver) {
        if (prop !== 'query') {
          const val = Reflect.get(target, prop, receiver);
          return typeof val === 'function' ? val.bind(target) : val;
        }
        return (...args: unknown[]) => {
          const startedAt = performance.now();
          const sql =
            typeof args[0] === 'string'
              ? args[0]
              : typeof (args[0] as { text?: string } | undefined)?.text === 'string'
                ? (args[0] as { text: string }).text
                : '';
          const ret = (target.query as (...a: unknown[]) => unknown)(...args);
          if (ret && typeof (ret as Promise<unknown>).finally === 'function') {
            return (ret as Promise<unknown>).finally(() => {
              recordSqlQueryPerf(sql, performance.now() - startedAt);
            });
          }
          recordSqlQueryPerf(sql, performance.now() - startedAt);
          return ret;
        };
      },
    });
  }
}
