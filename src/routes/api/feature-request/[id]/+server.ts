import { json, type RequestHandler } from '@sveltejs/kit';
import { updateFeatureRequest } from '$lib/server/feature-request-db.js';

const VALID_JENIS = ['bug', 'fitur'];
const VALID_STATUS = ['menunggu', 'disetujui', 'ditolak', 'selesai'];

export const PATCH: RequestHandler = async ({ params, request }) => {
	try {
		const id = Number(params.id);
		if (!Number.isInteger(id) || id < 1) {
			return json({ error: 'ID permintaan tidak valid' }, { status: 400 });
		}

		const body = (await request.json()) as {
			jenis?: string;
			namaPemohon?: string;
			link?: string;
			kendala?: string;
			kondisiSaatIni?: string;
			kondisiDiinginkan?: string;
			status?: string;
			adminComment?: string;
		};

		const patch: {
			id: number;
			jenis?: string;
			namaPemohon?: string;
			link?: string;
			kendala?: string;
			kondisiSaatIni?: string;
			kondisiDiinginkan?: string;
			status?: string;
			adminComment?: string;
		} = { id };

		if (body.jenis !== undefined) {
			const jenis = String(body.jenis).trim().toLowerCase();
			if (!VALID_JENIS.includes(jenis)) {
				return json({ error: 'Jenis permintaan harus bug atau fitur' }, { status: 400 });
			}
			patch.jenis = jenis;
		}

		if (body.namaPemohon !== undefined) {
			const namaPemohon = String(body.namaPemohon).trim();
			if (!namaPemohon) {
				return json({ error: 'Nama pemohon wajib diisi' }, { status: 400 });
			}
			patch.namaPemohon = namaPemohon;
		}

		if (body.link !== undefined) {
			patch.link = String(body.link).trim();
		}

		if (body.kendala !== undefined) {
			const kendala = String(body.kendala).trim();
			if (!kendala) {
				return json({ error: 'Kendala yang dihadapi wajib diisi' }, { status: 400 });
			}
			patch.kendala = kendala;
		}

		if (body.kondisiSaatIni !== undefined) {
			const kondisiSaatIni = String(body.kondisiSaatIni).trim();
			if (!kondisiSaatIni) {
				return json({ error: 'Kondisi saat ini wajib diisi' }, { status: 400 });
			}
			patch.kondisiSaatIni = kondisiSaatIni;
		}

		if (body.kondisiDiinginkan !== undefined) {
			const kondisiDiinginkan = String(body.kondisiDiinginkan).trim();
			if (!kondisiDiinginkan) {
				return json({ error: 'Kondisi yang diinginkan wajib diisi' }, { status: 400 });
			}
			patch.kondisiDiinginkan = kondisiDiinginkan;
		}

		if (body.status !== undefined) {
			const status = String(body.status).trim().toLowerCase();
			if (!VALID_STATUS.includes(status)) {
				return json({ error: 'Status permintaan tidak valid' }, { status: 400 });
			}
			patch.status = status;
		}

		if (body.adminComment !== undefined) {
			patch.adminComment = String(body.adminComment).trim();
		}

		if (Object.keys(patch).length === 1) {
			return json({ error: 'Tidak ada perubahan yang dikirim' }, { status: 400 });
		}

		const item = updateFeatureRequest(patch);
		if (!item) {
			return json({ error: 'Permintaan tidak ditemukan' }, { status: 404 });
		}

		return json({ ok: true, item });
	} catch (e) {
		console.error('Gagal memperbarui feature request:', e);
		return json({ error: 'Gagal memperbarui permintaan' }, { status: 500 });
	}
};
