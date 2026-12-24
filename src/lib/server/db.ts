// SQLite database for tempe orders
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import type { PesananRow } from '$lib/utils/csv';

const DB_PATH = path.join(process.cwd(), 'data', 'orders.db');

// Ensure data directory exists
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('busy_timeout = 5000');

// Pastikan skema tersedia di clone baru (dev di desktop)
db.exec(`
	CREATE TABLE IF NOT EXISTS orders (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		tanggal TEXT NOT NULL,
		id_sales TEXT NOT NULL,
		nama_sales TEXT NOT NULL,
		tempe_oranye INTEGER DEFAULT 0,
		tempe_hijau INTEGER DEFAULT 0,
		tempe_merah INTEGER DEFAULT 0,
		status TEXT CHECK(status IN ('pesan', 'libur')) DEFAULT 'pesan',
		saved_at TEXT NOT NULL,
		created_at TEXT DEFAULT (datetime('now', 'localtime')),
		id_transaksi TEXT,
		google_sheet_row INTEGER,
		UNIQUE(tanggal, id_sales)
	);
	CREATE INDEX IF NOT EXISTS idx_orders_tanggal ON orders(tanggal);
`);

// ── Migration: add id_transaksi & google_sheet_row ─────────────────────────
function runMigration() {
	// Check if id_transaksi column already exists
	const cols = db.prepare(`PRAGMA table_info(orders)`).all() as { name: string }[];
	const hasIdTransaksi = cols.some(c => c.name === 'id_transaksi');
	const hasSheetRow = cols.some(c => c.name === 'google_sheet_row');

	if (!hasIdTransaksi) {
		console.log('Migrating: adding id_transaksi column...');
		db.exec(`ALTER TABLE orders ADD COLUMN id_transaksi TEXT`);
	}
	if (!hasSheetRow) {
		console.log('Migrating: adding google_sheet_row column...');
		db.exec(`ALTER TABLE orders ADD COLUMN google_sheet_row INTEGER`);
	}

	// Backfill id_transaksi for rows that don't have one
	const backfilled = db.prepare(`
		UPDATE orders SET id_transaksi = ? WHERE id_transaksi IS NULL AND id = ?
	`);

	const nullRows = db.prepare(`SELECT id FROM orders WHERE id_transaksi IS NULL`).all() as { id: number }[];
	for (const row of nullRows) {
		backfilled.run(crypto.randomUUID(), row.id);
	}
	if (nullRows.length > 0) {
		console.log(`Backfilled id_transaksi for ${nullRows.length} existing rows`);
	}
}

runMigration();

// ── Prepared statements ─────────────────────────────────────────────────────

/** Full insert/upsert — returns the id_transaksi */
const stmtUpsert = db.prepare(`
	INSERT INTO orders (tanggal, id_sales, nama_sales, tempe_oranye, tempe_hijau, tempe_merah, status, saved_at, id_transaksi)
	VALUES (@tanggal, @id_sales, @nama_sales, @tempe_oranye, @tempe_hijau, @tempe_merah, @status, @saved_at, @id_transaksi)
	ON CONFLICT(tanggal, id_sales) DO UPDATE SET
		nama_sales = @nama_sales,
		tempe_oranye = @tempe_oranye,
		tempe_hijau = @tempe_hijau,
		tempe_merah = @tempe_merah,
		status = @status,
		saved_at = @saved_at,
		id_transaksi = COALESCE(orders.id_transaksi, @id_transaksi)
`);

/** Get existing id_transaksi & google_sheet_row for a (date, id_sales) pair */
const stmtGetMeta = db.prepare(`
	SELECT id, id_transaksi, google_sheet_row
	FROM orders
	WHERE tanggal = @tanggal AND id_sales = @id_sales
`);

/** Update google_sheet_row after appending to sheet */
const stmtSetSheetRow = db.prepare(`
	UPDATE orders SET google_sheet_row = @row WHERE id_transaksi = @id_transaksi
`);

/** Get order by id_transaksi (full row) */
const stmtGetById = db.prepare(`
	SELECT id, tanggal, id_sales, nama_sales, tempe_oranye, tempe_hijau, tempe_merah, status, saved_at, created_at, id_transaksi, google_sheet_row
	FROM orders
	WHERE id_transaksi = ?
`);

const stmtLoad = db.prepare(`
	SELECT tanggal, id_sales, nama_sales, tempe_oranye, tempe_hijau, tempe_merah, status
	FROM orders
	WHERE tanggal LIKE ?
	ORDER BY nama_sales ASC
`);

const stmtReset = db.prepare(`DELETE FROM orders WHERE tanggal LIKE ?`);
const stmtDates = db.prepare(`
	SELECT DISTINCT substr(tanggal, 1, 10) as date
	FROM orders
	ORDER BY date DESC
`);

/** Get all orders that don't have google_sheet_row (need initial sheet sync) */
const stmtUnsynced = db.prepare(`
	SELECT id, tanggal, id_sales, nama_sales, tempe_oranye, tempe_hijau, tempe_merah, status, saved_at, created_at, id_transaksi, google_sheet_row
	FROM orders
	WHERE google_sheet_row IS NULL
	ORDER BY id ASC
`);

/** Get all orders with sheet mapping for full refresh */
const stmtAllWithSheet = db.prepare(`
	SELECT id, tanggal, id_sales, nama_sales, tempe_oranye, tempe_hijau, tempe_merah, status, saved_at, created_at, id_transaksi, google_sheet_row
	FROM orders
	WHERE google_sheet_row IS NOT NULL
	ORDER BY google_sheet_row ASC
`);

/** Get all orders for full sync */
const stmtAll = db.prepare(`
	SELECT id, tanggal, id_sales, nama_sales, tempe_oranye, tempe_hijau, tempe_merah, status, saved_at, created_at, id_transaksi, google_sheet_row
	FROM orders
	ORDER BY id ASC
`);

// ── Exported types ──────────────────────────────────────────────────────────

export interface OrderMeta {
	id: number;
	id_transaksi: string;
	google_sheet_row: number | null;
}

export interface OrderFull {
	id: number;
	tanggal: string;
	id_sales: string;
	nama_sales: string;
	tempe_oranye: number;
	tempe_hijau: number;
	tempe_merah: number;
	status: string;
	saved_at: string;
	created_at: string;
	id_transaksi: string;
	google_sheet_row: number | null;
}

// ── Exported functions ──────────────────────────────────────────────────────

/**
 * Save/upsert a single order.
 * Returns the order metadata (id_transaksi, google_sheet_row).
 * If new row: generates id_transaksi. Existing row: preserves existing id_transaksi.
 */
export function saveOrder(row: PesananRow): OrderMeta {
	const tanggal = row.tanggal;
	const id_sales = row.id_sales;

	// Check if already exists
	const existing = stmtGetMeta.get({ tanggal, id_sales }) as OrderMeta | undefined;

	const id_transaksi = existing?.id_transaksi || crypto.randomUUID();

	stmtUpsert.run({
		tanggal,
		id_sales,
		nama_sales: row.nama_sales || '',
		tempe_oranye: row.tempe_oranye || 0,
		tempe_hijau: row.tempe_hijau || 0,
		tempe_merah: row.tempe_merah || 0,
		status: row.status || 'pesan',
		saved_at: tanggal,
		id_transaksi,
	});

	// Re-fetch to get the canonical state (id, google_sheet_row after upsert)
	const updated = stmtGetMeta.get({ tanggal, id_sales }) as OrderMeta;
	return updated;
}

/**
 * Update google_sheet_row for a given id_transaksi.
 */
export function setSheetRow(id_transaksi: string, row: number): void {
	stmtSetSheetRow.run({ id_transaksi, row });
}

/**
 * Get order data by id_transaksi
 */
export function getOrderById(id_transaksi: string): OrderFull | undefined {
	return stmtGetById.get(id_transaksi) as OrderFull | undefined;
}

/**
 * Get unsynced orders (first save, no GS row yet)
 */
export function getUnsyncedOrders(): OrderFull[] {
	return stmtUnsynced.all() as OrderFull[];
}

/**
 * Get all orders that already have sheet mapping
 */
export function getAllWithSheet(): OrderFull[] {
	return stmtAllWithSheet.all() as OrderFull[];
}

/**
 * Get ALL orders (for full rebuild)
 */
export function getAllOrders(): OrderFull[] {
	return stmtAll.all() as OrderFull[];
}

/**
 * Load all orders for a given date (YYYY-MM-DD)
 */
export function loadOrders(date: string): PesananRow[] {
	return stmtLoad.all(`${date}%`) as PesananRow[];
}

/**
 * Clear all orders for a given date (YYYY-MM-DD)
 */
export function resetOrders(date: string): void {
	stmtReset.run(`${date}%`);
}

/**
 * Get all distinct dates that have orders
 */
export function getDates(): string[] {
	const rows = stmtDates.all() as { date: string }[];
	return rows.map(r => r.date);
}

/**
 * Get order metadata (id_transaksi, google_sheet_row) by tanggal + id_sales
 */
export function getOrderMeta(tanggal: string, id_sales: string): OrderMeta | undefined {
	return stmtGetMeta.get({ tanggal, id_sales }) as OrderMeta | undefined;
}

// Export raw db for advanced use cases
export { db };
