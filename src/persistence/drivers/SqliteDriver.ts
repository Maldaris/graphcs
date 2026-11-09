/**
 * Abstraction for SQLite database operations.
 * Allows swapping implementations (better-sqlite3 for server, sql.js for browser).
 */

/**
 * Bindable parameter types for SQLite.
 */
export type BindableValue = string | number | bigint | Buffer | null | undefined;

/**
 * Represents a prepared SQL statement that can be executed multiple times.
 */
export interface PreparedStatement<TRow = unknown> {
    /**
     * Execute the statement for a single row result (e.g., INSERT, UPDATE, DELETE)
     * @param params - Parameters to bind to the statement
     * @returns RunResult with changes and lastInsertRowid
     */
    run(...params: BindableValue[]): RunResult;
    
    /**
     * Execute the statement and return all matching rows
     * @param params - Parameters to bind to the statement
     * @returns Array of result rows
     */
    all(...params: BindableValue[]): TRow[];
    
    /**
     * Execute the statement and return the first matching row
     * @param params - Parameters to bind to the statement
     * @returns First result row or undefined
     */
    get(...params: BindableValue[]): TRow | undefined;
}

/**
 * Result of executing a statement that modifies data.
 */
export interface RunResult {
    /** Number of rows changed */
    changes: number;
    /** ID of the last inserted row (for autoincrement tables) */
    lastInsertRowid: number | bigint;
}

/**
 * Options for opening a SQLite database.
 */
export interface SqliteDriverOptions {
    /** Open database in read-only mode */
    readonly?: boolean;
    /** Create the database file if it doesn't exist */
    fileMustExist?: boolean;
    /** Use in-memory database (path is ignored) */
    memory?: boolean;
}

/**
 * Driver interface for SQLite database operations.
 * Implementations must provide synchronous operations for better-sqlite3 compatibility.
 */
export interface SqliteDriver {
    /**
     * Prepare a SQL statement for execution.
     * @param sql - The SQL statement to prepare
     * @returns A prepared statement object
     */
    prepare<TRow = unknown>(sql: string): PreparedStatement<TRow>;
    
    /**
     * Execute raw SQL (for schema operations, pragmas, etc.)
     * @param sql - The SQL to execute
     */
    exec(sql: string): void;
    
    /**
     * Close the database connection.
     */
    close(): void;
    
    /**
     * Check if the database connection is open.
     */
    get isOpen(): boolean;
    
    /**
     * Run multiple statements in a transaction.
     * If any statement fails, the transaction is rolled back.
     * @param fn - Function containing the transaction operations
     * @returns The result of the transaction function
     */
    transaction<T>(fn: () => T): T;
}

