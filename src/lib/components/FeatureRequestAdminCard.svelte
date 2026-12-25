<script lang="ts">
	import { base } from '$app/paths';
	import { buildFeatureRequestPrompt } from '$lib/utils/feature-request-prompt';

	interface FeatureRequestItem {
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

	let {
		request,
		onUpdated,
	}: {
		request: FeatureRequestItem;
		onUpdated: (item: FeatureRequestItem) => void;
	} = $props();

	let jenis = $state(request.jenis);
	let namaPemohon = $state(request.namaPemohon);
	let link = $state(request.link);
	let kendala = $state(request.kendala);
	let kondisiSaatIni = $state(request.kondisiSaatIni);
	let kondisiDiinginkan = $state(request.kondisiDiinginkan);
	let adminComment = $state(request.adminComment);
	let status = $state(request.status);

	let isOpen = $state(false);
	let showEdit = $state(false);
	let isSaving = $state(false);
	let message = $state('');
	let messageIsError = $state(false);
	let copied = $state(false);
	let copiedTimer: ReturnType<typeof setTimeout> | null = null;
	let promptEl = $state<HTMLTextAreaElement | null>(null);

	function formatWaktu(value: string): string {
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) return value;
		return date.toLocaleString('id-ID', {
			timeZone: 'Asia/Jakarta',
			day: '2-digit',
			month: 'short',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
		});
	}

	function statusLabel(value: string): string {
		if (value === 'menunggu') return 'Menunggu';
		if (value === 'disetujui') return 'Disetujui';
		if (value === 'ditolak') return 'Ditolak';
		if (value === 'selesai') return 'Selesai';
		return value;
	}

	const promptText = $derived(
		buildFeatureRequestPrompt({
			jenis,
			namaPemohon,
			link,
			kendala,
			kondisiSaatIni,
			kondisiDiinginkan,
			status,
			adminComment,
		})
	);

	function applyUpdated(item: FeatureRequestItem) {
		jenis = item.jenis;
		namaPemohon = item.namaPemohon;
		link = item.link;
		kendala = item.kendala;
		kondisiSaatIni = item.kondisiSaatIni;
		kondisiDiinginkan = item.kondisiDiinginkan;
		adminComment = item.adminComment;
		status = item.status;
		onUpdated(item);
	}

	async function saveRequest(extra?: { status?: string }) {
		if (isSaving) return;
		message = '';
		messageIsError = false;

		const cleanJenis = jenis;
		const cleanNamaPemohon = namaPemohon.trim();
		const cleanLink = link.trim();
		const cleanKendala = kendala.trim();
		const cleanSaatIni = kondisiSaatIni.trim();
		const cleanDiinginkan = kondisiDiinginkan.trim();
		if (!cleanNamaPemohon) {
			message = 'Nama pemohon wajib diisi.';
			messageIsError = true;
			return;
		}
		if (!cleanKendala || !cleanSaatIni || !cleanDiinginkan) {
			message = 'Semua field permintaan wajib diisi.';
			messageIsError = true;
			return;
		}

		isSaving = true;
		try {
			const res = await fetch(`${base}/api/feature-request/${request.id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					jenis: cleanJenis,
					namaPemohon: cleanNamaPemohon,
					link: cleanLink,
					kendala: cleanKendala,
					kondisiSaatIni: cleanSaatIni,
					kondisiDiinginkan: cleanDiinginkan,
					adminComment: adminComment.trim(),
					...(extra || {}),
				}),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(data?.error || 'Gagal menyimpan perubahan');

			const updated = data?.item as FeatureRequestItem | undefined;
			if (updated) applyUpdated(updated);
			if (!extra?.status) showEdit = false;
			message =
				extra?.status === 'selesai'
					? 'Permintaan ditandai selesai.'
					: 'Perubahan berhasil disimpan.';
			messageIsError = false;
		} catch (e) {
			message = (e as Error).message || 'Gagal menyimpan perubahan';
			messageIsError = true;
		} finally {
			isSaving = false;
		}
	}

	async function copyPrompt() {
		try {
			if (navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(promptText);
			} else {
				throw new Error('Clipboard API tidak tersedia');
			}
		} catch {
			promptEl?.focus();
			promptEl?.select();
			document.execCommand('copy');
		}
		copied = true;
		if (copiedTimer) clearTimeout(copiedTimer);
		copiedTimer = setTimeout(() => {
			copied = false;
		}, 2500);
	}
</script>

<article class="req-card" class:done={status === 'selesai'}>
	<button
		type="button"
		class="req-header"
		onclick={() => (isOpen = !isOpen)}
		aria-expanded={isOpen}
	>
		<span class="req-top">
			<span class="req-id">#{request.id}</span>
			<span class="type-badge" class:fitur={jenis === 'fitur'}>
				{jenis === 'fitur' ? 'Fitur' : 'Bug'}
			</span>
			<span class="req-time">{formatWaktu(request.createdAt)}</span>
			<span
				class="status-badge"
				class:menunggu={status === 'menunggu'}
				class:disetujui={status === 'disetujui'}
				class:selesai={status === 'selesai'}
				class:ditolak={status === 'ditolak'}
			>
				{statusLabel(status)}
			</span>
			<span class="toggle-icon">{isOpen ? '−' : '+'}</span>
		</span>
	</button>

	{#if !isOpen}
		<p class="preview">{kendala}</p>
	{:else}
		<button type="button" class="btn-toggle" onclick={() => (showEdit = !showEdit)}>
			{showEdit ? 'Tutup Edit' : 'Edit Permintaan'}
		</button>

		{#if !showEdit}
			<div class="readonly">
				<div class="req-field">
					<span class="field-label">Pemohon</span>
					<p>{namaPemohon || '-'}</p>
				</div>
				{#if link}
					<div class="req-field">
						<span class="field-label">Link yang Ingin Dirubah</span>
						<p class="link-text">{link}</p>
					</div>
				{/if}
				<div class="req-field">
					<span class="field-label">Kendala yang Dihadapi</span>
					<p>{kendala}</p>
				</div>
				<div class="req-field">
					<span class="field-label">Kondisi Saat Ini</span>
					<p>{kondisiSaatIni}</p>
				</div>
				<div class="req-field">
					<span class="field-label">Kondisi yang Diinginkan</span>
					<p>{kondisiDiinginkan}</p>
				</div>
				{#if adminComment}
					<div class="req-field">
						<span class="field-label">Komentar Admin</span>
						<p>{adminComment}</p>
					</div>
				{/if}
			</div>
		{:else}
			<div class="edit-form">
				<div class="field">
					<label for={`jenis-${request.id}`}>Jenis Permintaan</label>
					<select id={`jenis-${request.id}`} class="select" bind:value={jenis}>
						<option value="bug">Bug</option>
						<option value="fitur">Fitur</option>
					</select>
				</div>
				<div class="field">
					<label for={`nama-pemohon-${request.id}`}>Nama Pemohon</label>
					<input
						id={`nama-pemohon-${request.id}`}
						type="text"
						class="input"
						placeholder="Nama pemohon"
						bind:value={namaPemohon}
					/>
				</div>
				<div class="field">
					<label for={`link-${request.id}`}>Link yang Ingin Dirubah (Opsional)</label>
					<input
						id={`link-${request.id}`}
						type="text"
						class="input"
						placeholder="https://... atau /route"
						bind:value={link}
					/>
				</div>
				<div class="field">
					<label for={`kendala-${request.id}`}>Kendala yang Dihadapi</label>
					<textarea
						id={`kendala-${request.id}`}
						class="textarea"
						rows="3"
						bind:value={kendala}
					></textarea>
				</div>
				<div class="field">
					<label for={`saat-ini-${request.id}`}>Kondisi Saat Ini</label>
					<textarea
						id={`saat-ini-${request.id}`}
						class="textarea"
						rows="3"
						bind:value={kondisiSaatIni}
					></textarea>
				</div>
				<div class="field">
					<label for={`diinginkan-${request.id}`}>Kondisi yang Diinginkan</label>
					<textarea
						id={`diinginkan-${request.id}`}
						class="textarea"
						rows="3"
						bind:value={kondisiDiinginkan}
					></textarea>
				</div>
			</div>
		{/if}

		<div class="field comment-field">
			<label for={`admin-comment-${request.id}`}>Komentar Admin</label>
			<textarea
				id={`admin-comment-${request.id}`}
				class="textarea"
				rows="2"
				placeholder="Catatan admin atau instruksi tambahan untuk AI..."
				bind:value={adminComment}
			></textarea>
		</div>

		<div class="action-row">
			<button type="button" class="btn-save" onclick={() => saveRequest()} disabled={isSaving}>
				{isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
			</button>
			<button
				type="button"
				class="btn-done"
				onclick={() => saveRequest({ status: 'selesai' })}
				disabled={isSaving || status === 'selesai'}
			>
				{status === 'selesai' ? 'Sudah Selesai' : 'Selesai'}
			</button>
			<button type="button" class="btn-copy" onclick={copyPrompt} disabled={isSaving}>
				{copied ? '✓ Prompt Disalin' : 'Copy Prompt AI'}
			</button>
		</div>

		{#if message}
			<p class="message" class:error={messageIsError} class:success={!messageIsError}>
				{message}
			</p>
		{/if}

		<div class="prompt-box">
			<div class="prompt-head">
				<span>Prompt untuk AI (OpenCode)</span>
				<small>Copy lalu tempel ke aplikasi OpenCode</small>
			</div>
			<textarea
				class="prompt-text"
				readonly
				rows="14"
				value={promptText}
				bind:this={promptEl}
			></textarea>
		</div>
	{/if}
</article>

<style>
	.req-card {
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 12px;
		padding: 0.9rem;
		display: flex;
		flex-direction: column;
		gap: 0.65rem;
	}

	.req-card.done {
		border-color: #2e6b38;
		background: #1a221c;
	}

	.req-header {
		width: 100%;
		padding: 0;
		background: transparent;
		border: none;
		color: inherit;
		text-align: left;
		-webkit-tap-highlight-color: transparent;
	}

	.req-top {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.45rem;
		padding-bottom: 0.55rem;
		border-bottom: 1px solid #2e2e2e;
	}

	.toggle-icon {
		font-size: 1.05rem;
		font-weight: 700;
		color: #ff9800;
		line-height: 1;
		margin-left: 0.15rem;
	}

	.preview {
		font-size: 0.82rem;
		color: #999;
		line-height: 1.45;
		word-break: break-word;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.req-id {
		font-size: 0.78rem;
		color: #ff9800;
		font-weight: 800;
	}

	.req-time {
		font-size: 0.72rem;
		color: #777;
		margin-right: auto;
		font-variant-numeric: tabular-nums;
	}

	.type-badge {
		padding: 0.1rem 0.45rem;
		border-radius: 999px;
		font-size: 0.65rem;
		font-weight: 800;
		text-transform: uppercase;
		background: #3a1e1e;
		border: 1px solid #7a2c2c;
		color: #ff8a80;
	}

	.type-badge.fitur {
		background: #1e2f3f;
		border-color: #2e5f8a;
		color: #7cc4ff;
	}

	.status-badge {
		padding: 0.12rem 0.5rem;
		border-radius: 999px;
		font-size: 0.68rem;
		font-weight: 700;
		white-space: nowrap;
	}

	.status-badge.menunggu {
		background: #33301c;
		border: 1px solid #6b6230;
		color: #e6d37a;
	}

	.status-badge.disetujui {
		background: #1e2f3f;
		border: 1px solid #2e5f8a;
		color: #7cc4ff;
	}

	.status-badge.selesai {
		background: #1c3520;
		border: 1px solid #2e6b38;
		color: #81c784;
	}

	.status-badge.ditolak {
		background: #3a1e1e;
		border: 1px solid #7a2c2c;
		color: #ff8a80;
	}

	.btn-toggle {
		align-self: flex-start;
		padding: 0.45rem 0.75rem;
		background: #2a2a2a;
		color: #ff9800;
		border: 1px dashed #555;
		border-radius: 8px;
		font-size: 0.78rem;
		font-weight: 700;
		-webkit-tap-highlight-color: transparent;
	}

	.readonly {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.req-field {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}

	.field-label {
		font-size: 0.68rem;
		color: #777;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		font-weight: 700;
	}

	.req-field p {
		font-size: 0.85rem;
		color: #d8d8d8;
		line-height: 1.5;
		white-space: pre-wrap;
		word-break: break-word;
	}

	.link-text {
		color: #7cc4ff !important;
		word-break: break-all;
	}

	.edit-form {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
	}

	.field {
		margin-bottom: 0.75rem;
	}

	.comment-field {
		margin-bottom: 0;
	}

	.field label {
		display: block;
		font-size: 0.8rem;
		color: #aaa;
		margin-bottom: 0.35rem;
		font-weight: 600;
	}

	.input,
	.textarea,
	.select {
		width: 100%;
		padding: 0.6rem 0.75rem;
		background: #121212;
		color: #e0e0e0;
		border: 1px solid #444;
		border-radius: 8px;
		font-size: 0.88rem;
		line-height: 1.45;
		outline: none;
	}

	.textarea {
		resize: vertical;
	}

	.input:focus,
	.textarea:focus,
	.select:focus {
		border-color: #ff9800;
	}

	.action-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.action-row button {
		flex: 1;
		min-width: 120px;
		padding: 0.6rem 0.65rem;
		border-radius: 8px;
		border: none;
		font-size: 0.8rem;
		font-weight: 700;
		-webkit-tap-highlight-color: transparent;
	}

	.action-row button:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.btn-save {
		background: #2a2a2a;
		color: #e0e0e0;
		border: 1px solid #444 !important;
	}

	.btn-done {
		background: #4caf50;
		color: #fff;
	}

	.btn-copy {
		background: #ff9800;
		color: #121212;
	}

	.message {
		font-size: 0.78rem;
		padding: 0.45rem 0.6rem;
		border-radius: 8px;
	}

	.message.success {
		background: #1c3520;
		color: #81c784;
	}

	.message.error {
		background: #3a1e1e;
		color: #ff8a80;
	}

	.prompt-box {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}

	.prompt-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 0.4rem;
		font-size: 0.78rem;
		color: #ff9800;
		font-weight: 700;
	}

	.prompt-head small {
		font-size: 0.68rem;
		color: #777;
		font-weight: 400;
	}

	.prompt-text {
		width: 100%;
		padding: 0.7rem;
		background: #121212;
		color: #cfcfcf;
		border: 1px solid #3a3a3a;
		border-radius: 8px;
		font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
		font-size: 0.72rem;
		line-height: 1.45;
		resize: vertical;
	}
</style>
