import { error } from '@sveltejs/kit';
import { getPabrikKaryawanMaster } from '$lib/server/tahu-gsheet.js';

export const prerender = false;

export async function load({ params }: { params: { pabrik: string } }) {
	const { pabrikList } = await getPabrikKaryawanMaster();
	const pabrik = pabrikList.find((p) => p.id === params.pabrik);
	if (!pabrik) {
		throw error(404, 'Pabrik tidak ditemukan');
	}
	return { pabrik };
}
