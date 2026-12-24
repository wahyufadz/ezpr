import { json, type RequestHandler } from '@sveltejs/kit';
import {
	loadTahuData,
	saveTahuData,
	type TahuAbsensiItem,
	type TahuKerusakan,
	type TahuPengeluaranItem,
	type TahuPesananItem,
	type TahuSavePayload,
} from '$lib/server/tahu-gsheet.js';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = (await request.json()) as {
			tanggal?: string;
			pabrik?: string;
			absensi?: TahuAbsensiItem[];
			pengeluaran?: TahuPengeluaranItem[];
			pesanan?: TahuPesananItem[];
			kerusakan?: Partial<TahuKerusakan>;
		};

		if (!body?.tanggal || !body?.pabrik) {
			return json(
				{ error: 'Missing required fields: tanggal, pabrik' },
				{ status: 400 }
			);
		}

		const payload: TahuSavePayload = {
			tanggal: body.tanggal,
			pabrik: body.pabrik,
		};

		if (Array.isArray(body.absensi)) {
			payload.absensi = body.absensi.map((item) => ({
				nama: String(item.nama || ''),
				absensi: String(item.absensi || ''),
			}));
		}
		if (Array.isArray(body.pengeluaran)) {
			payload.pengeluaran = body.pengeluaran.map((item) => ({
				label: String(item.label || ''),
				nominal: Number(item.nominal) || 0,
			}));
		}
		if (Array.isArray(body.pesanan)) {
			payload.pesanan = body.pesanan
				.map((item) => ({
					nama: String(item.nama || ''),
					pesanan: Number(item.pesanan) || 0,
				}))
				.filter((item) => item.pesanan > 0);
		}
		if (body.kerusakan && typeof body.kerusakan === 'object') {
			payload.kerusakan = {
				rusak: String(body.kerusakan.rusak ?? ''),
				keterangan: String(body.kerusakan.keterangan ?? ''),
			};
		}

		if (!payload.absensi && !payload.pengeluaran && !payload.pesanan && !payload.kerusakan) {
			return json(
				{ error: 'Tidak ada data yang dikirim untuk disimpan' },
				{ status: 400 }
			);
		}

		const isMainInput =
			payload.absensi !== undefined ||
			payload.pesanan !== undefined ||
			payload.kerusakan !== undefined;

		if (isMainInput) {
			const existing = await loadTahuData(payload.tanggal, payload.pabrik);
			const alreadyInput =
				existing.absensi.length > 0 ||
				existing.pesanan.length > 0 ||
				existing.kerusakan !== null;

			if (alreadyInput) {
				return json(
					{
						error:
							'Data sudah diinput untuk pabrik ini hari ini. Hubungi admin untuk menghapus data lama jika ingin input ulang.',
					},
					{ status: 409 }
				);
			}
		}

		await saveTahuData(payload);
		return json({ ok: true });
	} catch (e) {
		console.error('Error saving tahu data:', e);
		return json({ error: 'Gagal menyimpan data ke Google Sheet' }, { status: 500 });
	}
};
