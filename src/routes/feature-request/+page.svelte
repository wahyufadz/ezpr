<script lang="ts">
	import { base } from '$app/paths';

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

	let requests = $state<FeatureRequestItem[]>([]);
	let isLoading = $state(true);
	let loadError = $state('');
	let showForm = $state(false);

	let jenis = $state('bug');
	let namaPemohon = $state('');
	let link = $state('');
	let kendala = $state('');
	let kondisiSaatIni = $state('');
	let kondisiDiinginkan = $state('');
	let isSubmitting = $state(false);
	let toast = $state('');
	let toastTimer: ReturnType<typeof setTimeout> | null = null;

	function showToast(msg: string) {
		toast = msg;
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			toast = '';
		}, 2500);
	}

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

	function statusLabel(status: string): string {
		if (status === 'menunggu') return 'Menunggu';
		if (status === 'disetujui') return 'Disetujui';
		if (status === 'ditolak') return 'Ditolak';
		if (status === 'selesai') return 'Selesai';
		return status;
	}

	async function loadRequests() {
		isLoading = true;
		loadError = '';
		try {
			const res = await fetch(`${base}/api/feature-request`);
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || 'Gagal memuat permintaan');
			requests = data?.requests || [];
		} catch (e) {
			loadError = (e as Error).message || 'Gagal memuat permintaan';
		} finally {
			isLoading = false;
		}
	}

	loadRequests();

	async function kirimPermintaan() {
		if (isSubmitting) return;

		const cleanNamaPemohon = namaPemohon.trim();
		const cleanLink = link.trim();
		const cleanKendala = kendala.trim();
		const cleanSaatIni = kondisiSaatIni.trim();
		const cleanDiinginkan = kondisiDiinginkan.trim();

		if (!cleanNamaPemohon) {
			showToast('⚠️ Nama pemohon wajib diisi');
			return;
		}
		if (!cleanKendala) {
			showToast('⚠️ Kendala yang dihadapi wajib diisi');
			return;
		}
		if (!cleanSaatIni) {
			showToast('⚠️ Kondisi saat ini wajib diisi');
			return;
		}
		if (!cleanDiinginkan) {
			showToast('⚠️ Kondisi yang diinginkan wajib diisi');
			return;
		}

		isSubmitting = true;
		try {
			const res = await fetch(`${base}/api/feature-request`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					jenis,
					namaPemohon: cleanNamaPemohon,
					link: cleanLink,
					kendala: cleanKendala,
					kondisiSaatIni: cleanSaatIni,
					kondisiDiinginkan: cleanDiinginkan,
				}),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(data?.error || 'Gagal mengirim permintaan');

			const item = data?.item as FeatureRequestItem | undefined;
			if (item) requests = [item, ...requests];

			jenis = 'bug';
			namaPemohon = '';
			link = '';
			kendala = '';
			kondisiSaatIni = '';
			kondisiDiinginkan = '';
			showForm = false;
			showToast('✅ Permintaan berhasil dikirim');
		} catch (e) {
			console.error('Gagal mengirim feature request:', e);
			showToast('❌ Gagal mengirim, coba lagi');
		} finally {
			isSubmitting = false;
		}
	}

	const canSubmit = $derived(
		['bug', 'fitur'].includes(jenis) &&
			namaPemohon.trim().length > 0 &&
			kendala.trim().length > 0 &&
			kondisiSaatIni.trim().length > 0 &&
			kondisiDiinginkan.trim().length > 0 &&
			!isSubmitting
	);
</script>

<div class="app">
	<header class="header">
		<h1>Laporan Bug &amp; Permintaan</h1>
		<p>Kendala yang dihadapi, kondisi saat ini, dan kondisi yang diinginkan.</p>
	</header>

	<main class="main">
		<section class="form-card">
			<button
				type="button"
				class="toggle-form-btn"
				onclick={() => (showForm = !showForm)}
			>
				{showForm ? 'Tutup Form' : '+ Buat Laporan / Permintaan'}
			</button>

			{#if showForm}
				<div class="form-body">
					<h2>Buat Laporan / Permintaan</h2>

					<div class="field">
						<label>Jenis Permintaan</label>
						<div class="type-options">
							<button
								type="button"
								class="type-option"
								class:active={jenis === 'bug'}
								onclick={() => (jenis = 'bug')}
							>
								🐞 BUG
							</button>
							<button
								type="button"
								class="type-option"
								class:active={jenis === 'fitur'}
								onclick={() => (jenis = 'fitur')}
							>
								✨ FITUR
							</button>
						</div>
					</div>

					<div class="field">
						<label for="fr-nama-pemohon">Nama Pemohon</label>
						<input
							id="fr-nama-pemohon"
							type="text"
							class="input"
							placeholder="Nama Anda"
							bind:value={namaPemohon}
						/>
					</div>

					<div class="field">
						<label for="fr-link">Link yang Ingin Dirubah (Opsional)</label>
						<input
							id="fr-link"
							type="text"
							class="input"
							placeholder="https://... atau /route"
							bind:value={link}
						/>
					</div>

					<div class="field">
						<label for="fr-kendala">Kendala yang Dihadapi</label>
						<textarea
							id="fr-kendala"
							class="textarea"
							rows="3"
							placeholder="Ceritakan kendala atau bug yang terjadi..."
							bind:value={kendala}
						></textarea>
					</div>

					<div class="field">
						<label for="fr-saat-ini">Kondisi Saat Ini</label>
						<textarea
							id="fr-saat-ini"
							class="textarea"
							rows="3"
							placeholder="Apa yang terjadi saat ini..."
							bind:value={kondisiSaatIni}
						></textarea>
					</div>

					<div class="field">
						<label for="fr-diinginkan">Kondisi yang Diinginkan</label>
						<textarea
							id="fr-diinginkan"
							class="textarea"
							rows="3"
							placeholder="Bagaimana kondisi yang diharapkan..."
							bind:value={kondisiDiinginkan}
						></textarea>
					</div>

					<button
						type="button"
						class="btn-submit"
						onclick={kirimPermintaan}
						disabled={!canSubmit}
					>
						{isSubmitting ? 'Mengirim...' : 'Kirim Permintaan'}
					</button>
				</div>
			{/if}
		</section>

		<section class="list-section">
			<div class="section-head">
				<h2>Daftar Permintaan</h2>
				{#if !isLoading}
					<span class="count-pill">{requests.length} permintaan</span>
				{/if}
			</div>

			{#if isLoading}
				<div class="hint">⏳ Memuat daftar permintaan...</div>
			{:else if loadError}
				<div class="error-box">
					<p>❌ {loadError}</p>
					<button type="button" class="retry-btn" onclick={loadRequests}>Coba Lagi</button>
				</div>
			{:else if requests.length === 0}
				<div class="empty-box">Belum ada permintaan yang dikirim.</div>
			{:else}
				<div class="request-list">
					{#each requests as req (req.id)}
						<article class="request-card">
							<div class="request-top">
								<span class="request-id">#{req.id}</span>
								<span class="type-badge" class:fitur={req.jenis === 'fitur'}>
									{req.jenis === 'fitur' ? 'Fitur' : 'Bug'}
								</span>
								<span class="request-time">{formatWaktu(req.createdAt)}</span>
								<span
									class="status-badge"
									class:menunggu={req.status === 'menunggu'}
									class:disetujui={req.status === 'disetujui'}
									class:selesai={req.status === 'selesai'}
									class:ditolak={req.status === 'ditolak'}
								>
									{statusLabel(req.status)}
								</span>
							</div>

							<div class="request-field">
								<span class="field-label">Pemohon</span>
								<p>{req.namaPemohon || '-'}</p>
							</div>
							{#if req.link}
								<div class="request-field">
									<span class="field-label">Link yang Ingin Dirubah</span>
									<p class="link-text">{req.link}</p>
								</div>
							{/if}
							<div class="request-field">
								<span class="field-label">Kendala yang Dihadapi</span>
								<p>{req.kendala}</p>
							</div>
							<div class="request-field">
								<span class="field-label">Kondisi Saat Ini</span>
								<p>{req.kondisiSaatIni}</p>
							</div>
							<div class="request-field">
								<span class="field-label">Kondisi yang Diinginkan</span>
								<p>{req.kondisiDiinginkan}</p>
							</div>
							{#if req.adminComment}
								<div class="request-field admin-comment-field">
									<span class="field-label">Komentar Admin</span>
									<p>{req.adminComment}</p>
								</div>
							{/if}
						</article>
					{/each}
				</div>
			{/if}
		</section>
	</main>

	{#if toast}
		<div class="toast">{toast}</div>
	{/if}
</div>

<style>
	.app {
		max-width: 720px;
		margin: 0 auto;
		padding: 1rem 1rem 3rem;
		min-height: 100vh;
	}

	.header {
		padding: 0.75rem 0 1rem;
		text-align: center;
	}

	.header h1 {
		font-size: 1.35rem;
		color: #fff;
		margin-bottom: 0.25rem;
	}

	.header p {
		font-size: 0.82rem;
		color: #888;
	}

	.main {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}

	.form-card {
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 14px;
		padding: 1rem;
	}

	.form-card h2,
	.section-head h2 {
		font-size: 0.95rem;
		color: #ff9800;
	}

	.form-card h2 {
		margin-bottom: 0.85rem;
	}

	.toggle-form-btn {
		width: 100%;
		padding: 0.75rem;
		background: #2a2a2a;
		color: #ff9800;
		border: 1px dashed #555;
		border-radius: 10px;
		font-weight: 700;
		font-size: 0.9rem;
		-webkit-tap-highlight-color: transparent;
	}

	.toggle-form-btn:active {
		background: #333;
	}

	.form-body {
		margin-top: 0.9rem;
	}

	.type-options {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}

	.type-option {
		padding: 0.65rem 0.5rem;
		background: #121212;
		color: #aaa;
		border: 1px solid #444;
		border-radius: 10px;
		font-weight: 700;
		font-size: 0.85rem;
		-webkit-tap-highlight-color: transparent;
	}

	.type-option.active {
		background: #2a2214;
		border-color: #ff9800;
		color: #ff9800;
	}

	.field {
		margin-bottom: 0.85rem;
	}

	.field label {
		display: block;
		font-size: 0.8rem;
		color: #aaa;
		margin-bottom: 0.35rem;
		font-weight: 600;
	}

	.input,
	.textarea {
		width: 100%;
		padding: 0.65rem 0.8rem;
		background: #121212;
		color: #e0e0e0;
		border: 1px solid #444;
		border-radius: 8px;
		font-size: 0.92rem;
		line-height: 1.45;
		outline: none;
	}

	.textarea {
		min-height: 78px;
		resize: vertical;
	}

	.input:focus,
	.textarea:focus {
		border-color: #ff9800;
	}

	.input::placeholder,
	.textarea::placeholder {
		color: #666;
	}

	.btn-submit {
		width: 100%;
		padding: 0.8rem;
		background: #ff9800;
		color: #121212;
		border: none;
		border-radius: 10px;
		font-size: 0.95rem;
		font-weight: 800;
		-webkit-tap-highlight-color: transparent;
	}

	.btn-submit:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.btn-submit:active:not(:disabled) {
		opacity: 0.85;
	}

	.section-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 0.6rem;
	}

	.count-pill {
		font-size: 0.72rem;
		color: #ff9800;
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 999px;
		padding: 0.12rem 0.55rem;
		font-weight: 700;
		white-space: nowrap;
	}

	.hint {
		text-align: center;
		color: #888;
		font-size: 0.85rem;
		padding: 1rem;
	}

	.error-box {
		text-align: center;
		color: #f44336;
		padding: 2rem 1rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 12px;
	}

	.retry-btn {
		padding: 0.55rem 1.25rem;
		background: #4caf50;
		color: #fff;
		border: none;
		border-radius: 8px;
		font-weight: 700;
	}

	.empty-box {
		text-align: center;
		color: #777;
		padding: 2rem 1rem;
		background: #1a1a1a;
		border: 1px solid #2a2a2a;
		border-radius: 12px;
		font-size: 0.88rem;
	}

	.request-list {
		display: flex;
		flex-direction: column;
		gap: 0.7rem;
	}

	.request-card {
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 12px;
		padding: 0.85rem 0.9rem;
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}

	.request-top {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;
		padding-bottom: 0.55rem;
		border-bottom: 1px solid #2e2e2e;
	}

	.request-id {
		font-size: 0.78rem;
		color: #ff9800;
		font-weight: 800;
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

	.request-time {
		font-size: 0.72rem;
		color: #777;
		margin-right: auto;
		font-variant-numeric: tabular-nums;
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

	.request-field {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}

	.field-label {
		font-size: 0.68rem;
		color: #777;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		font-weight: 700;
	}

	.request-field p {
		font-size: 0.85rem;
		color: #d8d8d8;
		line-height: 1.5;
		white-space: pre-wrap;
		word-break: break-word;
	}

	.admin-comment-field p {
		color: #ffcc80;
	}

	.link-text {
		color: #7cc4ff !important;
		word-break: break-all;
	}

	.toast {
		position: fixed;
		bottom: 1.5rem;
		left: 50%;
		transform: translateX(-50%);
		background: #333;
		color: #fff;
		padding: 0.6rem 1.25rem;
		border-radius: 20px;
		font-size: 0.88rem;
		font-weight: 600;
		z-index: 200;
		animation: toast-in 0.2s ease;
		white-space: nowrap;
	}

	@keyframes toast-in {
		from {
			opacity: 0;
			transform: translateX(-50%) translateY(10px);
		}
		to {
			opacity: 1;
			transform: translateX(-50%) translateY(0);
		}
	}
</style>
