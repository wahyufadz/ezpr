// SQLite storage untuk pengeluaran petty cash kasir.
// Aplikasi hanya membaca/menulis ke SQLite. Sinkronisasi ke Google Sheets
// dilakukan terpisah oleh cron (lihat scripts/sync-kasir.mjs).

import { db } from './db.js';

db.exec(`
	CREATE TABLE IF NOT EXISTS kasir_pengeluaran (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		tanggal TEXT NOT NULL,
		keterangan TEXT NOT NULL,
		nominal INTEGER NOT NULL DEFAULT 0,
		saved_at TEXT NOT NULL,
		created_at TEXT NOT NULL,
		jenis TEXT NOT NULL DEFAULT 'LAINNYA',
		sumber_berulang TEXT NOT NULL DEFAULT '',
		diedit INTEGER NOT NULL DEFAULT 0
	);
	CREATE INDEX IF NOT EXISTS idx_kasir_pengeluaran_tanggal
		ON kasir_pengeluaran(tanggal);
	CREATE TABLE IF NOT EXISTS kasir_recurring (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		nama TEXT NOT NULL UNIQUE
	);
	CREATE TABLE IF NOT EXISTS kasir_meta (
		key TEXT PRIMARY KEY,
		value TEXT NOT NULL
	);
`);

export interface KasirTransaction {
	id: number;
	tanggal: string;
	keterangan: string;
	nominal: number;
	savedAt: string;
	createdAt: string;
	isRecurring: boolean;
	isEdited: boolean;
}

export interface KasirImportRow {
	tanggal: string;
	keterangan: string;
	nominal: number;
	savedAt: string;
	createdAt: string;
	jenis: 'BERULANG' | 'LAINNYA';
	sumberBerulang: string;
	diedit: boolean;
}

interface RawKasirRow {
	id: number;
	tanggal: string;
	keterangan: string;
	nominal: number;
	saved_at: string;
	created_at: string;
	jenis: string;
	sumber_berulang: string;
	diedit: number;
}

export function nowLocal(): string {
	const now = new Date();
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, '0');
	const d = String(now.getDate()).padStart(2, '0');
	const hh = String(now.getHours()).padStart(2, '0');
	const mm = String(now.getMinutes()).padStart(2, '0');
	return `${y}-${m}-${d} ${hh}:${mm}`;
}

const stmtMetaGet = db.prepare(`SELECT value FROM kasir_meta WHERE key = ?`);
const stmtMetaSet = db.prepare(`
	INSERT INTO kasir_meta (key, value) VALUES (?, ?)
	ON CONFLICT(key) DO UPDATE SET value = excluded.value
`);
const stmtGetById = db.prepare(`
	SELECT id, tanggal, keterangan, nominal, saved_at, created_at, jenis, sumber_berulang, diedit
	FROM kasir_pengeluaran
	WHERE id = ?
`);
const stmtInsert = db.prepare(`
	INSERT INTO kasir_pengeluaran
		(tanggal, keterangan, nominal, saved_at, created_at, jenis, sumber_berulang, diedit)
	VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
const stmtUpdate = db.prepare(`
	UPDATE kasir_pengeluaran
	SET tanggal = ?, keterangan = ?, nominal = ?, saved_at = ?, jenis = ?, sumber_berulang = ?, diedit = ?
	WHERE id = ?
`);

function mapRow(row: RawKasirRow): KasirTransaction {
	const isRecurring = row.jenis === 'BERULANG';
	return {
		id: row.id,
		tanggal: row.tanggal,
		keterangan: row.keterangan,
		nominal: row.nominal,
		savedAt: row.saved_at,
		createdAt: row.created_at,
		isRecurring,
		isEdited: isRecurring && row.diedit === 1,
	};
}

export function getKasirMeta(key: string): string | null {
	const row = stmtMetaGet.get(key) as { value: string } | undefined;
	return row?.value ?? null;
}

export function setKasirMeta(key: string, value: string): void {
	stmtMetaSet.run(key, value);
}

export function countKasirTransactions(): number {
	const row = db.prepare(`SELECT COUNT(*) as total FROM kasir_pengeluaran`).get() as {
		total: number;
	};
	return row.total;
}

export function countKasirTransactionsByDate(tanggal: string): number {
	const row = db
		.prepare(`SELECT COUNT(*) as total FROM kasir_pengeluaran WHERE tanggal = ?`)
		.get(tanggal) as { total: number };
	return row.total;
}

export function getRecurringMasterNames(): string[] {
	const rows = db.prepare(`SELECT nama FROM kasir_recurring ORDER BY id ASC`).all() as {
		nama: string;
	}[];
	return rows.map((r) => r.nama);
}

export function replaceRecurringMaster(names: string[]): void {
	const cleanNames: string[] = [];
	const seen = new Set<string>();
	for (const raw of names) {
		const name = String(raw ?? '').trim();
		if (!name) continue;
		const key = name.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		cleanNames.push(name);
	}

	const deleteAll = db.prepare(`DELETE FROM kasir_recurring`);
	const insert = db.prepare(`INSERT INTO kasir_recurring (nama) VALUES (?)`);
	const tx = db.transaction(() => {
		deleteAll.run();
		for (const name of cleanNames) insert.run(name);
	});
	tx();
}

export function importKasirRows(rows: KasirImportRow[]): number {
	if (rows.length === 0) return 0;
	const tx = db.transaction((items: KasirImportRow[]) => {
		for (const item of items) {
			stmtInsert.run(
				item.tanggal,
				item.keterangan,
				item.nominal,
				item.savedAt,
				item.createdAt,
				item.jenis,
				item.sumberBerulang,
				item.diedit ? 1 : 0
			);
		}
	});
	tx(rows);
	return rows.length;
}

/**
 * Pastikan semua transaksi berulang dari master tersedia untuk tanggal tertentu.
 * Yang sudah ada pada tanggal tersebut (berdasarkan sumber berulang) tidak ditambah lagi.
 */
export function ensureRecurringForDate(
	tanggal: string,
	recurringNames: string[],
	savedAt: string,
	createdAt: string
): number {
	const existing = db
		.prepare(
			`SELECT keterangan, jenis, sumber_berulang FROM kasir_pengeluaran WHERE tanggal = ?`
		)
		.all(tanggal) as {
		keterangan: string;
		jenis: string;
		sumber_berulang: string;
	}[];

	const existingSources = new Set<string>();
	for (const row of existing) {
		if (row.jenis !== 'BERULANG') continue;
		const source = String(row.sumber_berulang || row.keterangan || '')
			.trim()
			.toLowerCase();
		if (source) existingSources.add(source);
	}

	const missing = recurringNames.filter((name) => {
		const key = name.trim().toLowerCase();
		return key && !existingSources.has(key);
	});
	if (missing.length === 0) return 0;

	const tx = db.transaction((items: string[]) => {
		for (const name of items) {
			const cleanName = name.trim();
			stmtInsert.run(
				tanggal,
				cleanName,
				0,
				savedAt,
				createdAt,
				'BERULANG',
				cleanName,
				0
			);
		}
	});
	tx(missing);
	return missing.length;
}

export function loadKasirTransactions(tanggal: string): KasirTransaction[] {
	const rows = db
		.prepare(
			`SELECT id, tanggal, keterangan, nominal, saved_at, created_at, jenis, sumber_berulang, diedit
			 FROM kasir_pengeluaran
			 WHERE tanggal = ?
			 ORDER BY id ASC`
		)
		.all(tanggal) as RawKasirRow[];
	return rows.map(mapRow);
}

export function createKasirTransaction(input: {
	tanggal: string;
	keterangan: string;
	nominal: number;
	savedAt: string;
	createdAt: string;
}): KasirTransaction {
	const recurringNames = getRecurringMasterNames();
	const matched =
		recurringNames.find(
			(name) => name.trim().toLowerCase() === input.keterangan.trim().toLowerCase()
		) ?? null;
	const isRecurring = Boolean(matched);

	const info = stmtInsert.run(
		input.tanggal,
		input.keterangan,
		input.nominal,
		input.savedAt,
		input.createdAt,
		isRecurring ? 'BERULANG' : 'LAINNYA',
		matched || '',
		0
	);

	const row = stmtGetById.get(Number(info.lastInsertRowid)) as RawKasirRow;
	return mapRow(row);
}

export function updateKasirTransaction(input: {
	id: number;
	tanggal: string;
	keterangan: string;
	nominal: number;
	savedAt: string;
}): KasirTransaction {
	const existing = stmtGetById.get(input.id) as RawKasirRow | undefined;
	if (!existing) {
		throw new Error('Transaksi tidak ditemukan');
	}

	const isRecurring = existing.jenis === 'BERULANG';
	let source = existing.sumber_berulang || '';
	if (isRecurring && !source) {
		const recurringNames = getRecurringMasterNames();
		const find = (value: string) =>
			recurringNames.find(
				(name) => name.trim().toLowerCase() === value.trim().toLowerCase()
			);
		source =
			find(existing.keterangan) || find(input.keterangan) || existing.keterangan || '';
	}

	const diedit = isRecurring ? 1 : 0;
	stmtUpdate.run(
		input.tanggal,
		input.keterangan,
		input.nominal,
		input.savedAt,
		isRecurring ? 'BERULANG' : 'LAINNYA',
		isRecurring ? source : '',
		diedit,
		input.id
	);

	const row = stmtGetById.get(input.id) as RawKasirRow;
	return mapRow(row);
}

export interface RecurringExpenseItem {
	id: number;
	nama: string;
}

export function todayJakarta(): string {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: 'Asia/Jakarta',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
	}).formatToParts(new Date());
	const get = (type: string) => parts.find((part) => part.type === type)?.value || '';
	return `${get('year')}-${get('month')}-${get('day')}`;
}

export function listRecurringExpenses(): RecurringExpenseItem[] {
	const rows = db
		.prepare(`SELECT id, nama FROM kasir_recurring ORDER BY id ASC`)
		.all() as RecurringExpenseItem[];
	return rows;
}

export function createRecurringExpense(nama: string): RecurringExpenseItem {
	const cleanName = nama.trim();
	if (!cleanName) throw new Error('Nama pengeluaran berulang wajib diisi');

	const duplicate = db
		.prepare(`SELECT id FROM kasir_recurring WHERE lower(nama) = lower(?)`)
		.get(cleanName) as { id: number } | undefined;
	if (duplicate) throw new Error('Nama pengeluaran berulang sudah ada');

	const info = db.prepare(`INSERT INTO kasir_recurring (nama) VALUES (?)`).run(cleanName);
	const row = db
		.prepare(`SELECT id, nama FROM kasir_recurring WHERE id = ?`)
		.get(Number(info.lastInsertRowid)) as RecurringExpenseItem;
	return row;
}

export function updateRecurringExpense(id: number, nama: string): RecurringExpenseItem | null {
	const cleanName = nama.trim();
	if (!cleanName) throw new Error('Nama pengeluaran berulang wajib diisi');

	const existing = db
		.prepare(`SELECT id, nama FROM kasir_recurring WHERE id = ?`)
		.get(id) as RecurringExpenseItem | undefined;
	if (!existing) return null;

	const duplicate = db
		.prepare(`SELECT id FROM kasir_recurring WHERE lower(nama) = lower(?) AND id != ?`)
		.get(cleanName, id) as { id: number } | undefined;
	if (duplicate) throw new Error('Nama pengeluaran berulang sudah ada');

	db.prepare(`UPDATE kasir_recurring SET nama = ? WHERE id = ?`).run(cleanName, id);
	return { id, nama: cleanName };
}

export function deleteRecurringExpense(id: number): boolean {
	const existing = db
		.prepare(`SELECT id FROM kasir_recurring WHERE id = ?`)
		.get(id) as { id: number } | undefined;
	if (!existing) return false;
	db.prepare(`DELETE FROM kasir_recurring WHERE id = ?`).run(id);
	return true;
}
