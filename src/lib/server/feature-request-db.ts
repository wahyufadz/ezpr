// SQLite storage untuk laporan bug / feature request pengguna.

import { db } from './db.js';

db.exec(`
	CREATE TABLE IF NOT EXISTS feature_requests (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		jenis TEXT NOT NULL DEFAULT 'bug',
		nama_pemohon TEXT NOT NULL DEFAULT '',
		link TEXT NOT NULL DEFAULT '',
		kendala TEXT NOT NULL,
		kondisi_saat_ini TEXT NOT NULL,
		kondisi_diinginkan TEXT NOT NULL,
		status TEXT NOT NULL DEFAULT 'menunggu',
		admin_comment TEXT NOT NULL DEFAULT '',
		created_at TEXT NOT NULL
	);
	CREATE INDEX IF NOT EXISTS idx_feature_requests_id ON feature_requests(id DESC);
`);

// Migrasi kolom untuk database yang sudah terlanjur dibuat sebelumnya.
const existingColumns = db.prepare(`PRAGMA table_info(feature_requests)`).all() as {
	name: string;
}[];
if (!existingColumns.some((col) => col.name === 'jenis')) {
	db.exec(`ALTER TABLE feature_requests ADD COLUMN jenis TEXT NOT NULL DEFAULT 'bug'`);
}
if (!existingColumns.some((col) => col.name === 'admin_comment')) {
	db.exec(`ALTER TABLE feature_requests ADD COLUMN admin_comment TEXT NOT NULL DEFAULT ''`);
}
if (!existingColumns.some((col) => col.name === 'nama_pemohon')) {
	db.exec(`ALTER TABLE feature_requests ADD COLUMN nama_pemohon TEXT NOT NULL DEFAULT ''`);
}
if (!existingColumns.some((col) => col.name === 'link')) {
	db.exec(`ALTER TABLE feature_requests ADD COLUMN link TEXT NOT NULL DEFAULT ''`);
}

export interface FeatureRequestItem {
	id: number;
	jenis: string;
	namaPemohon: string;
	link: string;
	kendala: string;
	kondisiSaatIni: string;
	kondisiDiinginkan: string;
	status: string;
	adminComment: string;
	createdAt: string;
}

interface RawFeatureRequest {
	id: number;
	jenis: string;
	nama_pemohon: string;
	link: string;
	kendala: string;
	kondisi_saat_ini: string;
	kondisi_diinginkan: string;
	status: string;
	admin_comment: string;
	created_at: string;
}

function mapRow(row: RawFeatureRequest): FeatureRequestItem {
	return {
		id: row.id,
		jenis: row.jenis || 'bug',
		namaPemohon: row.nama_pemohon || '',
		link: row.link || '',
		kendala: row.kendala,
		kondisiSaatIni: row.kondisi_saat_ini,
		kondisiDiinginkan: row.kondisi_diinginkan,
		status: row.status,
		adminComment: row.admin_comment || '',
		createdAt: row.created_at,
	};
}

const stmtInsert = db.prepare(`
	INSERT INTO feature_requests
		(jenis, nama_pemohon, link, kendala, kondisi_saat_ini, kondisi_diinginkan, status, admin_comment, created_at)
	VALUES (?, ?, ?, ?, ?, ?, 'menunggu', '', ?)
`);
const stmtGetById = db.prepare(`
	SELECT id, jenis, nama_pemohon, link, kendala, kondisi_saat_ini, kondisi_diinginkan, status, admin_comment, created_at
	FROM feature_requests
	WHERE id = ?
`);

export function createFeatureRequest(input: {
	jenis: string;
	namaPemohon: string;
	link: string;
	kendala: string;
	kondisiSaatIni: string;
	kondisiDiinginkan: string;
}): FeatureRequestItem {
	const createdAt = new Date().toISOString();
	const info = stmtInsert.run(
		input.jenis,
		input.namaPemohon,
		input.link,
		input.kendala,
		input.kondisiSaatIni,
		input.kondisiDiinginkan,
		createdAt
	);
	const row = stmtGetById.get(Number(info.lastInsertRowid)) as RawFeatureRequest;
	return mapRow(row);
}

export function getFeatureRequestById(id: number): FeatureRequestItem | null {
	const row = stmtGetById.get(id) as RawFeatureRequest | undefined;
	return row ? mapRow(row) : null;
}

export function updateFeatureRequest(input: {
	id: number;
	jenis?: string;
	namaPemohon?: string;
	link?: string;
	kendala?: string;
	kondisiSaatIni?: string;
	kondisiDiinginkan?: string;
	status?: string;
	adminComment?: string;
}): FeatureRequestItem | null {
	const existing = getFeatureRequestById(input.id);
	if (!existing) return null;

	const jenis = input.jenis ?? existing.jenis;
	const namaPemohon = input.namaPemohon ?? existing.namaPemohon;
	const link = input.link ?? existing.link;
	const kendala = input.kendala ?? existing.kendala;
	const kondisiSaatIni = input.kondisiSaatIni ?? existing.kondisiSaatIni;
	const kondisiDiinginkan = input.kondisiDiinginkan ?? existing.kondisiDiinginkan;
	const status = input.status ?? existing.status;
	const adminComment = input.adminComment ?? existing.adminComment;

	db.prepare(
		`UPDATE feature_requests
		 SET jenis = ?, nama_pemohon = ?, link = ?, kendala = ?,
		     kondisi_saat_ini = ?, kondisi_diinginkan = ?, status = ?, admin_comment = ?
		 WHERE id = ?`
	).run(
		jenis,
		namaPemohon,
		link,
		kendala,
		kondisiSaatIni,
		kondisiDiinginkan,
		status,
		adminComment,
		input.id
	);

	return getFeatureRequestById(input.id);
}

export function listFeatureRequests(limit = 500): FeatureRequestItem[] {
	const safeLimit = Math.max(1, Math.min(5000, Math.floor(limit)));
	const rows = db
		.prepare(
			`SELECT id, jenis, nama_pemohon, link, kendala, kondisi_saat_ini, kondisi_diinginkan, status, admin_comment, created_at
			 FROM feature_requests
			 ORDER BY id DESC
			 LIMIT ?`
		)
		.all(safeLimit) as RawFeatureRequest[];
	return rows.map(mapRow);
}
