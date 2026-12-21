import { Injectable, Logger, OnModuleDestroy, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { BOARDS_TABLE_STATEMENTS } from './boards.schema';
import { QUESTS_TABLE_STATEMENTS } from '../quests/quests.schema';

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
      });
      await this.pool.query('SELECT 1');
      await this.withTransaction(async (client) => {
        for (const statement of BOARDS_TABLE_STATEMENTS) {
          await client.query(statement);
        }
        for (const statement of QUESTS_TABLE_STATEMENTS) {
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
    return this.withTransaction((client) => client.query<T>(sql, params));
  }

  async withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    if (!this.pool) {
      throw new ServiceUnavailableException('Database pool is not initialized');
    }
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }
}
