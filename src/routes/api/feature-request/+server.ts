import { json, type RequestHandler } from '@sveltejs/kit';
import {
	createFeatureRequest,
	listFeatureRequests,
} from '$lib/server/feature-request-db.js';

export const GET: RequestHandler = async () => {
	try {
		return json({ requests: listFeatureRequests() });
	} catch (e) {
		console.error('Gagal memuat feature request:', e);
		return json({ error: 'Gagal memuat daftar permintaan' }, { status: 500 });
	}
};

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = (await request.json()) as {
			jenis?: string;
			namaPemohon?: string;
			link?: string;
			kendala?: string;
			kondisiSaatIni?: string;
			kondisiDiinginkan?: string;
		};

		const jenis = String(body?.jenis || '').trim().toLowerCase();
		const namaPemohon = String(body?.namaPemohon || '').trim();
		const link = String(body?.link || '').trim();
		const kendala = String(body?.kendala || '').trim();
		const kondisiSaatIni = String(body?.kondisiSaatIni || '').trim();
		const kondisiDiinginkan = String(body?.kondisiDiinginkan || '').trim();

		if (!['bug', 'fitur'].includes(jenis)) {
			return json({ error: 'Jenis permintaan harus bug atau fitur' }, { status: 400 });
		}
		if (!namaPemohon) {
			return json({ error: 'Nama pemohon wajib diisi' }, { status: 400 });
		}
		if (!kendala) {
			return json({ error: 'Kendala yang dihadapi wajib diisi' }, { status: 400 });
		}
		if (!kondisiSaatIni) {
			return json({ error: 'Kondisi saat ini wajib diisi' }, { status: 400 });
		}
		if (!kondisiDiinginkan) {
			return json({ error: 'Kondisi yang diinginkan wajib diisi' }, { status: 400 });
		}

		const item = createFeatureRequest({
			jenis,
			namaPemohon,
			link,
			kendala,
			kondisiSaatIni,
			kondisiDiinginkan,
		});
		return json({ ok: true, item });
	} catch (e) {
		console.error('Gagal menyimpan feature request:', e);
		return json({ error: 'Gagal menyimpan permintaan' }, { status: 500 });
	}
};
