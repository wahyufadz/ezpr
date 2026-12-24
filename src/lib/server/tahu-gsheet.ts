// Google Sheets integration for Tahu orders
// - Master pelanggan/sales dibaca dari spreadsheet "input data" tab PELANGGAN
// - Master pabrik/karyawan dibaca dari tab KARYAWAN
// - Data harian disimpan ke 4 tab terpisah di spreadsheet yang sama

import { google } from 'googleapis';
import type { sheets_v4 } from 'googleapis';
import path from 'path';
import fs from 'fs';

// ── Config ──────────────────────────────────────────────────────────────────

const CREDENTIALS_PATH = path.join(process.cwd(), 'config', 'google-credentials.json');
const SPREADSHEET_ID = '1Fs9vK7OV1OJ3it4LxCmHxdqaQ7mb_WLQNNwYMH-d9-I';
const CUSTOMER_SHEET_NAME = 'PELANGGAN';
const KARYAWAN_SHEET_NAME = 'KARYAWAN';

export interface TahuPabrik {
	id: string;
	name: string;
}

export interface TahuMasterData {
	pabrikList: TahuPabrik[];
	karyawanList: Record<string, string[]>;
	salesListByPabrik: Record<string, string[]>;
}

export const TAHU_TABS = {
	absensi: 'Tahu Absensi',
	pengeluaran: 'Tahu Pengeluaran',
	pesanan: 'Tahu Pesanan',
	kerusakan: 'Tahu Kerusakan',
} as const;

type TahuTabKey = keyof typeof TAHU_TABS;

const TAB_HEADERS: Record<TahuTabKey, string[]> = {
	absensi: ['Tanggal', 'Pabrik', 'Karyawan', 'Absensi', 'Saved At', 'Created At'],
	pengeluaran: ['Tanggal', 'Pabrik', 'Label', 'Nominal', 'Saved At', 'Created At'],
	pesanan: ['Tanggal', 'Pabrik', 'Nama Sales', 'Jumlah Pesanan', 'Saved At', 'Created At'],
	kerusakan: ['Tanggal', 'Pabrik', 'Rusak', 'Keterangan', 'Saved At', 'Created At'],
};

// ── Auth ────────────────────────────────────────────────────────────────────

function getSheets(): sheets_v4.Sheets {
	const creds = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf-8'));
	const auth = new google.auth.GoogleAuth({
		credentials: creds,
		scopes: ['https://www.googleapis.com/auth/spreadsheets'],
	});
	return google.sheets({ version: 'v4', auth });
}

// ── Utils ───────────────────────────────────────────────────────────────────

function nowLocal(): string {
	const now = new Date();
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, '0');
	const d = String(now.getDate()).padStart(2, '0');
	const hh = String(now.getHours()).padStart(2, '0');
	const mm = String(now.getMinutes()).padStart(2, '0');
	return `${y}-${m}-${d} ${hh}:${mm}`;
}

// ── Master pelanggan dari spreadsheet "input data" ──────────────────────────

interface CustomerEntry {
	nama: string;
	pabrikTokens: string[];
}

/**
 * Baca tab PELANGGAN.
 * Kolom A = NAMA, kolom bertajuk TAHU = daftar pabrik tujuan (pisahkan dengan koma).
 */
async function readCustomerEntries(): Promise<CustomerEntry[]> {
	const sheets = getSheets();

	const meta = await sheets.spreadsheets.get({
		spreadsheetId: SPREADSHEET_ID,
		fields: 'sheets.properties.title',
	});

	const tabTitle =
		meta.data.sheets
			?.map((s) => s.properties?.title || '')
			.find((title) => title.trim().toUpperCase() === CUSTOMER_SHEET_NAME) ||
		CUSTOMER_SHEET_NAME;

	const resp = await sheets.spreadsheets.values.get({
		spreadsheetId: SPREADSHEET_ID,
		range: `'${tabTitle}'!A1:Z`,
	});

	const rows = resp.data.values || [];
	if (rows.length === 0) return [];

	const header = rows[0].map((cell) => String(cell ?? '').trim().toUpperCase());
	const tahuCol = header.indexOf('TAHU');
	const destCol = tahuCol >= 0 ? tahuCol : 5;

	const entries: CustomerEntry[] = [];
	for (const row of rows.slice(1)) {
		const nama = String(row[0] ?? '').trim();
		if (!nama) continue;

		const rawDest = String(row[destCol] ?? '').trim();
		const pabrikTokens =
			rawDest && rawDest !== '-'
				? rawDest
						.split(/[,;/]+/)
						.map((token) => token.trim())
						.filter(Boolean)
				: [];

		entries.push({ nama, pabrikTokens });
	}

	return entries;
}

// ── Master pabrik & karyawan dari tab KARYAWAN ──────────────────────────────

function slugifyPabrik(name: string): string {
	return name
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

/**
 * Ambil daftar pabrik dan karyawan dari tab KARYAWAN.
 * Format kolom: A = PABRIK, B = NAMA KARYAWAN.
 */
export async function getPabrikKaryawanMaster(): Promise<{
	pabrikList: TahuPabrik[];
	karyawanList: Record<string, string[]>;
}> {
	const sheets = getSheets();

	const meta = await sheets.spreadsheets.get({
		spreadsheetId: SPREADSHEET_ID,
		fields: 'sheets.properties.title',
	});

	const tabTitle =
		meta.data.sheets
			?.map((s) => s.properties?.title || '')
			.find((title) => title.trim().toUpperCase() === KARYAWAN_SHEET_NAME) ||
		KARYAWAN_SHEET_NAME;

	const resp = await sheets.spreadsheets.values.get({
		spreadsheetId: SPREADSHEET_ID,
		range: `'${tabTitle}'!A2:B`,
	});

	const pabrikList: TahuPabrik[] = [];
	const karyawanList: Record<string, string[]> = {};
	const seenPabrik = new Set<string>();

	for (const row of resp.data.values || []) {
		const pabrikName = String(row[0] ?? '').trim();
		const karyawanName = String(row[1] ?? '').trim();
		if (!pabrikName) continue;

		const id = slugifyPabrik(pabrikName);
		if (!id) continue;

		if (!seenPabrik.has(id)) {
			seenPabrik.add(id);
			pabrikList.push({ id, name: pabrikName });
			karyawanList[id] = [];
		}

		if (karyawanName && !karyawanList[id].includes(karyawanName)) {
			karyawanList[id].push(karyawanName);
		}
	}

	return { pabrikList, karyawanList };
}

/**
 * Ambil seluruh master data tahu: pabrik, karyawan, dan sales/pelanggan per pabrik.
 */
export async function getTahuMaster(): Promise<TahuMasterData> {
	const [{ pabrikList, karyawanList }, entries] = await Promise.all([
		getPabrikKaryawanMaster(),
		readCustomerEntries(),
	]);

	const salesListByPabrik: Record<string, string[]> = {};
	for (const pabrik of pabrikList) {
		salesListByPabrik[pabrik.id] = [];
	}

	const pabrikIdBySlug = new Map(
		pabrikList.map((pabrik) => [slugifyPabrik(pabrik.name), pabrik.id])
	);

	for (const entry of entries) {
		for (const token of entry.pabrikTokens) {
			const pabrikId = pabrikIdBySlug.get(slugifyPabrik(token));
			if (!pabrikId) continue;
			if (!salesListByPabrik[pabrikId].includes(entry.nama)) {
				salesListByPabrik[pabrikId].push(entry.nama);
			}
		}
	}

	return { pabrikList, karyawanList, salesListByPabrik };
}

// ── Ensure tab & header ─────────────────────────────────────────────────────

async function ensureTahuTabs(
	sheets: sheets_v4.Sheets
): Promise<Record<TahuTabKey, number>> {
	const meta = await sheets.spreadsheets.get({
		spreadsheetId: SPREADSHEET_ID,
		fields: 'sheets.properties(title,sheetId)',
	});

	const sheetIds = new Map<string, number>();
	for (const sheet of meta.data.sheets || []) {
		const title = sheet.properties?.title;
		const sheetId = sheet.properties?.sheetId;
		if (title && sheetId !== undefined && sheetId !== null) {
			sheetIds.set(title, sheetId);
		}
	}

	const result = {} as Record<TahuTabKey, number>;
	const formatRequests: sheets_v4.Schema$Request[] = [];

	for (const key of Object.keys(TAHU_TABS) as TahuTabKey[]) {
		const title = TAHU_TABS[key];
		let sheetId = sheetIds.get(title);

		if (sheetId === undefined) {
			const created = await sheets.spreadsheets.batchUpdate({
				spreadsheetId: SPREADSHEET_ID,
				requestBody: {
					requests: [{ addSheet: { properties: { title } } }],
				},
			});
			sheetId = created.data.replies?.[0]?.addSheet?.properties?.sheetId ?? 0;

			await sheets.spreadsheets.values.update({
				spreadsheetId: SPREADSHEET_ID,
				range: `'${title}'!A1:F1`,
				valueInputOption: 'RAW',
				requestBody: { values: [TAB_HEADERS[key]] },
			});

			formatRequests.push({
				repeatCell: {
					range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
					cell: {
						userEnteredFormat: {
							textFormat: { bold: true },
							backgroundColor: { red: 0.95, green: 0.95, blue: 0.95 },
						},
					},
					fields: 'userEnteredFormat(textFormat,backgroundColor)',
				},
			});

			sheetIds.set(title, sheetId);
		}

		result[key] = sheetId;
	}

	if (formatRequests.length > 0) {
		await sheets.spreadsheets.batchUpdate({
			spreadsheetId: SPREADSHEET_ID,
			requestBody: { requests: formatRequests },
		});
	}

	return result;
}

// ── Types ───────────────────────────────────────────────────────────────────

export interface TahuAbsensiItem {
	nama: string;
	absensi: string;
}

export interface TahuPengeluaranItem {
	label: string;
	nominal: number;
}

export interface TahuPesananItem {
	nama: string;
	pesanan: number;
}

export interface TahuKerusakan {
	rusak: string;
	keterangan: string;
}

export interface TahuSavePayload {
	tanggal: string;
	pabrik: string;
	absensi?: TahuAbsensiItem[];
	pengeluaran?: TahuPengeluaranItem[];
	pesanan?: TahuPesananItem[];
	kerusakan?: TahuKerusakan;
}

export interface TahuSavedData {
	absensi: TahuAbsensiItem[];
	pengeluaran: TahuPengeluaranItem[];
	pesanan: TahuPesananItem[];
	kerusakan: TahuKerusakan | null;
	savedAt: string;
}

// ── Read section ────────────────────────────────────────────────────────────

async function readRows(
	sheets: sheets_v4.Sheets,
	tabTitle: string
): Promise<string[][]> {
	try {
		const resp = await sheets.spreadsheets.values.get({
			spreadsheetId: SPREADSHEET_ID,
			range: `'${tabTitle}'!A2:F`,
		});
		return (resp.data.values || []).map((row) =>
			row.map((cell) => String(cell ?? ''))
		);
	} catch (err) {
		// Tab belum ada → anggap kosong
		const message = (err as Error).message || '';
		if (message.includes('Unable to parse range')) return [];
		throw err;
	}
}

/**
 * Baca data tersimpan untuk tanggal + pabrik tertentu.
 */
export async function loadTahuData(
	tanggal: string,
	pabrik: string
): Promise<TahuSavedData> {
	const sheets = getSheets();

	const [absensiRows, pengeluaranRows, pesananRows, kerusakanRows] = await Promise.all([
		readRows(sheets, TAHU_TABS.absensi),
		readRows(sheets, TAHU_TABS.pengeluaran),
		readRows(sheets, TAHU_TABS.pesanan),
		readRows(sheets, TAHU_TABS.kerusakan),
	]);

	const match = (row: string[]) => row[0] === tanggal && row[1] === pabrik;
	let savedAt = '';

	const absensi = absensiRows.filter(match).map((row) => {
		if (row[4]) savedAt = row[4];
		return { nama: row[2] || '', absensi: row[3] || '' };
	});

	const pengeluaran = pengeluaranRows.filter(match).map((row) => {
		if (row[4]) savedAt = row[4];
		return { label: row[2] || '', nominal: Number(row[3]) || 0 };
	});

	const pesanan = pesananRows.filter(match).map((row) => {
		if (row[4]) savedAt = row[4];
		return { nama: row[2] || '', pesanan: Number(row[3]) || 0 };
	});

	const kerusakanMatch = kerusakanRows.find(match);
	if (kerusakanMatch?.[4]) savedAt = kerusakanMatch[4];
	const kerusakan: TahuKerusakan | null = kerusakanMatch
		? { rusak: kerusakanMatch[2] || '', keterangan: kerusakanMatch[3] || '' }
		: null;

	return { absensi, pengeluaran, pesanan, kerusakan, savedAt };
}

// ── Replace rows for (tanggal, pabrik) in one tab ───────────────────────────

async function replaceSection(
	sheets: sheets_v4.Sheets,
	tabKey: TahuTabKey,
	sheetIds: Record<TahuTabKey, number>,
	tanggal: string,
	pabrik: string,
	rows: (string | number)[][]
): Promise<void> {
	const title = TAHU_TABS[tabKey];
	const existing = await readRows(sheets, title);

	// Row number di sheet = index data + 2 (baris 1 header)
	const rowsToDelete: number[] = [];
	for (let i = 0; i < existing.length; i++) {
		if (existing[i][0] === tanggal && existing[i][1] === pabrik) {
			rowsToDelete.push(i + 2);
		}
	}

	if (rowsToDelete.length > 0) {
		// Hapus dari bawah agar index tidak bergeser
		const requests: sheets_v4.Schema$Request[] = rowsToDelete
			.sort((a, b) => b - a)
			.map((rowNum) => ({
				deleteDimension: {
					range: {
						sheetId: sheetIds[tabKey],
						dimension: 'ROWS',
						startIndex: rowNum - 1,
						endIndex: rowNum,
					},
				},
			}));

		await sheets.spreadsheets.batchUpdate({
			spreadsheetId: SPREADSHEET_ID,
			requestBody: { requests },
		});
	}

	if (rows.length > 0) {
		await sheets.spreadsheets.values.append({
			spreadsheetId: SPREADSHEET_ID,
			range: `'${title}'!A:F`,
			valueInputOption: 'RAW',
			insertDataOption: 'INSERT_ROWS',
			requestBody: { values: rows },
		});
	}
}

// ── Save ────────────────────────────────────────────────────────────────────

/**
 * Simpan data tahu ke tab spreadsheet yang dikirim saja.
 * Bagian yang tidak dikirim (undefined) tidak diubah.
 * Untuk bagian yang dikirim, baris lama tanggal+pabrik yang sama diganti.
 */
export async function saveTahuData(payload: TahuSavePayload): Promise<void> {
	const sheets = getSheets();
	const sheetIds = await ensureTahuTabs(sheets);

	const savedAt = nowLocal();
	const createdAt = new Date().toISOString();

	if (payload.absensi) {
		const absensiRows = payload.absensi.map((item) => [
			payload.tanggal,
			payload.pabrik,
			item.nama,
			item.absensi,
			savedAt,
			createdAt,
		]);
		await replaceSection(
			sheets,
			'absensi',
			sheetIds,
			payload.tanggal,
			payload.pabrik,
			absensiRows
		);
	}

	if (payload.pengeluaran) {
		const pengeluaranRows = payload.pengeluaran.map((item) => [
			payload.tanggal,
			payload.pabrik,
			item.label,
			item.nominal,
			savedAt,
			createdAt,
		]);
		await replaceSection(
			sheets,
			'pengeluaran',
			sheetIds,
			payload.tanggal,
			payload.pabrik,
			pengeluaranRows
		);
	}

	if (payload.pesanan) {
		const pesananRows = payload.pesanan
			.filter((item) => Number(item.pesanan) > 0)
			.map((item) => [
				payload.tanggal,
				payload.pabrik,
				item.nama,
				item.pesanan,
				savedAt,
				createdAt,
			]);
		await replaceSection(
			sheets,
			'pesanan',
			sheetIds,
			payload.tanggal,
			payload.pabrik,
			pesananRows
		);
	}

	if (payload.kerusakan) {
		const rusak = payload.kerusakan.rusak.trim();
		const keterangan = payload.kerusakan.keterangan.trim();
		const kerusakanRows =
			rusak || keterangan
				? [[payload.tanggal, payload.pabrik, rusak, keterangan, savedAt, createdAt]]
				: [];
		await replaceSection(
			sheets,
			'kerusakan',
			sheetIds,
			payload.tanggal,
			payload.pabrik,
			kerusakanRows
		);
	}
}
