import Database from 'better-sqlite3';
import type { 
    SqliteDriver, 
    SqliteDriverOptions, 
    PreparedStatement, 
    RunResult,
    BindableValue
} from './SqliteDriver';

/**
 * SQLite driver implementation using better-sqlite3.
 * 
 * This is the server-side implementation providing synchronous,
 * high-performance SQLite operations via native C++ bindings.
 * 
 * @example
 * ```typescript
 * const driver = new BetterSqliteDriver('./data/game.db');
 * driver.exec('CREATE TABLE IF NOT EXISTS test (id INTEGER PRIMARY KEY)');
 * const stmt = driver.prepare<{ id: number }>('SELECT * FROM test');
 * const rows = stmt.all();
 * driver.close();
 * ```
 */
export class BetterSqliteDriver implements SqliteDriver {
    private _db: Database.Database | null;
    
    /**
     * Create a new BetterSqliteDriver instance.
     * @param path - Path to the database file, or ':memory:' for in-memory database
     * @param options - Optional driver configuration
     */
    constructor(path: string, options?: SqliteDriverOptions) {
        const betterSqliteOptions: Database.Options = {
            readonly: options?.readonly ?? false,
            fileMustExist: options?.fileMustExist ?? false,
        };
        
        // Use in-memory database if specified
        const dbPath = options?.memory ? ':memory:' : path;
        
        this._db = new Database(dbPath, betterSqliteOptions);
        
        // Enable WAL mode for better concurrency (ignored for in-memory)
        if (!options?.memory && !options?.readonly) {
            this._db.pragma('journal_mode = WAL');
        }
        
        // Enable foreign keys
        this._db.pragma('foreign_keys = ON');
    }
    
    /**
     * Get the underlying better-sqlite3 Database instance.
     * Useful for advanced operations not covered by the interface.
     */
    // eslint-disable-next-line no-restricted-syntax
    get rawDatabase(): Database.Database {
        this._ensureOpen();
        return this._db!;
    }
    
    /**
     * Check if the database connection is open.
     */
    // eslint-disable-next-line no-restricted-syntax
    get isOpen(): boolean {
        return this._db !== null && this._db.open;
    }
    
    /**
     * Prepare a SQL statement for execution.
     */
    prepare<TRow = unknown>(sql: string): PreparedStatement<TRow> {
        this._ensureOpen();
        const stmt = this._db!.prepare(sql);
        
        // Wrap the better-sqlite3 statement to match our interface
        return {
            run: (...params: BindableValue[]): RunResult => {
                const result = stmt.run(...params);
                return {
                    changes: result.changes,
                    lastInsertRowid: result.lastInsertRowid,
                };
            },
            all: (...params: BindableValue[]): TRow[] => {
                return stmt.all(...params) as TRow[];
            },
            get: (...params: BindableValue[]): TRow | undefined => {
                return stmt.get(...params) as TRow | undefined;
            },
        };
    }
    
    /**
     * Execute raw SQL statements.
     * Use for schema operations, pragmas, or multiple statements.
     */
    exec(sql: string): void {
        this._ensureOpen();
        this._db!.exec(sql);
    }
    
    /**
     * Run multiple statements in a transaction.
     * Automatically commits on success, rolls back on error.
     */
    transaction<T>(fn: () => T): T {
        this._ensureOpen();
        const transaction = this._db!.transaction(fn);
        return transaction();
    }
    
    /**
     * Close the database connection.
     */
    close(): void {
        if (this._db && this._db.open) {
            this._db.close();
        }
        this._db = null;
    }
    
    /**
     * Ensure the database is open before operations.
     */
    private _ensureOpen(): void {
        if (!this._db || !this._db.open) {
            throw new Error('Database is not open');
        }
    }
}

