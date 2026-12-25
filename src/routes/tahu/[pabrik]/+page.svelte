<script lang="ts">
	import { base } from '$app/paths';

	interface Pabrik {
		id: string;
		name: string;
	}

	interface MasterData {
		pabrikList: Pabrik[];
		karyawanList: Record<string, string[]>;
		salesListByPabrik: Record<string, string[]>;
	}

	let { data } = $props();
	const pabrik = $derived(data.pabrik);

	const absensiOptions = ['Rebus', 'Cetak', 'Potong', 'Libur', 'Pulang'];
	const totalSteps = 3;

	function getTodayStr(): string {
		const now = new Date();
		const jakarta = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }));
		const y = jakarta.getFullYear();
		const m = String(jakarta.getMonth() + 1).padStart(2, '0');
		const d = String(jakarta.getDate()).padStart(2, '0');
		return `${y}-${m}-${d}`;
	}

	const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
	const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

	function formatDisplayDate(dateStr: string): string {
		const parts = dateStr.split('-');
		if (parts.length !== 3) return dateStr;
		const d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
		return `${DAYS[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
	}

	let master = $state<MasterData | null>(null);
	let isLoadingMaster = $state(true);
	let masterError = $state('');
	let alreadyInput = $state(false);

	let step = $state(1);
	const selectedDate = getTodayStr();
	const selectedPabrik = $derived(pabrik.id);
	let isLoadingSaved = $state(false);

	let absensiKaryawan = $state<{ nama: string; absensi: string }[]>([]);
	let salesOrder = $state<{ nama: string; pesanan: number }[]>([]);
	let kerusakanRusak = $state('');
	let kerusakanKeterangan = $state('');

	let customNama = $state('');
	let customAbsensi = $state('');
	let showCustomPegawai = $state(false);
	let showCustomPelanggan = $state(false);
	let customPelangganNama = $state('');
	let customPelangganTahu = $state('');
	let showKerusakan = $state(false);

	let savedInfo = $state('');
	let isSaving = $state(false);
	let toast = $state('');
	let toastTimer: ReturnType<typeof setTimeout> | null = null;
	let searchSales = $state('');

	async function loadMaster() {
		isLoadingMaster = true;
		masterError = '';
		alreadyInput = false;
		try {
			const res = await fetch(`${base}/api/tahu/master`);
			const data = await res.json();
			if (!res.ok) throw new Error(data?.error || 'Gagal memuat data master');
			master = data as MasterData;
			initForm();
			await loadSavedData();
		} catch (e) {
			masterError = (e as Error).message || 'Gagal memuat data master';
		} finally {
			isLoadingMaster = false;
		}
	}

	loadMaster();

	function showToast(msg: string) {
		toast = msg;
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			toast = '';
		}, 2500);
	}

	function initForm() {
		if (!master) return;
		const karyawan = master.karyawanList[pabrik.id] || [];
		absensiKaryawan = karyawan.map((nama) => ({ nama, absensi: '' }));
		salesOrder = (master.salesListByPabrik[pabrik.id] || []).map((nama) => ({
			nama,
			pesanan: 0,
		}));
		kerusakanRusak = '';
		kerusakanKeterangan = '';
		customNama = '';
		customAbsensi = '';
		showCustomPegawai = false;
		showCustomPelanggan = false;
		customPelangganNama = '';
		customPelangganTahu = '';
		showKerusakan = false;
		searchSales = '';
	}

	async function loadSavedData() {
		if (!master) return;

		isLoadingSaved = true;
		try {
			const res = await fetch(
				`${base}/api/tahu/load?tanggal=${encodeURIComponent(selectedDate)}&pabrik=${encodeURIComponent(pabrik.id)}`
			);
			const data = await res.json();
			if (res.ok) {
				const hasMainData =
					(data?.absensi?.length ?? 0) > 0 ||
					(data?.pesanan?.length ?? 0) > 0 ||
					Boolean(data?.kerusakan);

				if (hasMainData) {
					alreadyInput = true;
					savedInfo = data.savedAt || '';
					return;
				}
			}
		} catch (e) {
			console.warn('Gagal memuat data tersimpan:', e);
		} finally {
			isLoadingSaved = false;
		}
	}

	function markDirty() {
		if (savedInfo) savedInfo = '';
	}

	function setAbsensi(nama: string, absensi: string) {
		const item = absensiKaryawan.find((k) => k.nama === nama);
		if (item) {
			item.absensi = absensi;
			markDirty();
		}
	}

	function updatePesanan(nama: string, value: string) {
		const clean = value.replace(/[^0-9]/g, '');
		const item = salesOrder.find((s) => s.nama === nama);
		if (item) {
			item.pesanan = clean === '' ? 0 : parseInt(clean, 10);
			markDirty();
		}
	}

	function updateRusak(value: string) {
		kerusakanRusak = value.replace(/[^0-9]/g, '');
		markDirty();
	}

	function tambahPegawai() {
		const nama = customNama.trim();
		if (!nama || !customAbsensi) return;
		if (absensiKaryawan.some((k) => k.nama.toLowerCase() === nama.toLowerCase())) {
			showToast('⚠️ Nama pegawai sudah ada');
			return;
		}
		absensiKaryawan = [...absensiKaryawan, { nama, absensi: customAbsensi }];
		customNama = '';
		customAbsensi = '';
		showCustomPegawai = false;
		markDirty();
		showToast('✅ Pegawai ditambahkan');
	}

	function updateCustomPelangganTahu(value: string) {
		customPelangganTahu = value.replace(/[^0-9]/g, '');
	}

	function tambahPelangganBaru() {
		const nama = customPelangganNama.trim();
		const jumlah = parseInt(customPelangganTahu, 10) || 0;
		if (!nama) {
			showToast('⚠️ Nama pelanggan wajib diisi');
			return;
		}
		if (!customPelangganTahu.trim() || jumlah <= 0) {
			showToast('⚠️ Jumlah tahu wajib diisi');
			return;
		}
		if (salesOrder.some((s) => s.nama.toLowerCase() === nama.toLowerCase())) {
			showToast('⚠️ Nama pelanggan sudah ada');
			return;
		}
		salesOrder = [...salesOrder, { nama, pesanan: jumlah }];
		customPelangganNama = '';
		customPelangganTahu = '';
		markDirty();
		showToast('✅ Pelanggan baru ditambahkan');
	}

	function nextStepValidation(): boolean {
		if (step === 1) return absensiKaryawan.every((k) => !!k.absensi);
		if (step === 2) return totalKebutuhan % 4 === 0;
		return true;
	}

	function nextStep() {
		if (step < totalSteps && nextStepValidation()) step += 1;
	}

	function prevStep() {
		if (step > 1) step -= 1;
	}

	const isNextBtnDisabled = $derived(step < totalSteps && !nextStepValidation());
	const totalPesanan = $derived(
		salesOrder.reduce((acc, item) => acc + (Number(item.pesanan) || 0), 0)
	);
	const totalRusak = $derived(
		parseInt(kerusakanRusak.replace(/[^0-9]/g, ''), 10) || 0
	);
	const totalKebutuhan = $derived(totalPesanan + totalRusak);
	const sakCount = $derived(Math.ceil(totalKebutuhan / 4));
	const kekuranganTahu = $derived(totalKebutuhan % 4 === 0 ? 0 : 4 - (totalKebutuhan % 4));
	const totalPesananText = $derived(
		(totalRusak > 0
			? `Total pesanan ${totalPesanan.toLocaleString('id-ID')} tahu + rusak ${totalRusak.toLocaleString('id-ID')} tahu = ${totalKebutuhan.toLocaleString('id-ID')} tahu / ${sakCount.toLocaleString('id-ID')} sak`
			: `Total pesanan ${totalPesanan.toLocaleString('id-ID')} tahu / ${sakCount.toLocaleString('id-ID')} sak`) +
			(kekuranganTahu > 0
				? ` (kurang ${kekuranganTahu.toLocaleString('id-ID')} tahu)`
				: '')
	);
	const filteredSales = $derived(
		searchSales
			? salesOrder.filter((s) =>
					s.nama.toLowerCase().includes(searchSales.toLowerCase())
				)
			: salesOrder
	);
	const selectedPabrikName = $derived(pabrik.name);

	async function handleSave() {
		if (!selectedPabrikName || isSaving) return;
		isSaving = true;
		try {
			const res = await fetch(`${base}/api/tahu/save`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					tanggal: selectedDate,
					pabrik: selectedPabrik,
					absensi: absensiKaryawan,
					pesanan: salesOrder
						.filter((item) => Number(item.pesanan) > 0)
						.map((item) => ({
							nama: item.nama,
							pesanan: Number(item.pesanan) || 0,
						})),
					kerusakan: {
						rusak: kerusakanRusak,
						keterangan: kerusakanKeterangan,
					},
				}),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(data?.error || 'Gagal menyimpan');

			const now = new Date();
			savedInfo = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
			showToast('✅ Data tersimpan ke Google Sheet');
			window.location.href = `${base}/tahu/${pabrik.id}/`;
		} catch (e) {
			console.error('Gagal menyimpan:', e);
			const msg = (e as Error).message || '';
			showToast(
				msg.toLowerCase().includes('sudah diinput')
					? '❌ Data sudah diinput'
					: '❌ Gagal menyimpan, coba lagi'
			);
		} finally {
			isSaving = false;
		}
	}
</script>

<div class="app">
	{#if isLoadingMaster}
		<div class="loading">⏳ Memuat data master...</div>
	{:else if masterError}
		<div class="error-box">
			<p>❌ {masterError}</p>
			<button class="retry-btn" onclick={loadMaster}>Coba Lagi</button>
		</div>
	{:else if master}
		<header class="header">
			<h1>Pesanan Tahu Harian</h1>
			<div class="pabrik-badge">{selectedPabrikName}</div>
			<div class="date-display">{formatDisplayDate(selectedDate)}</div>
			{#if savedInfo}
				<div class="updated-info">Terakhir tersimpan {savedInfo}</div>
			{/if}
		</header>

		{#if alreadyInput}
			<div class="locked-box">
				<div class="locked-icon">🔒</div>
				<h2>Data sudah diinput</h2>
				<p>
					Data untuk pabrik <strong>{selectedPabrikName}</strong> hari ini sudah tercatat di
					spreadsheet.
				</p>
				<p class="locked-note">
					Input hanya dapat dilakukan 1x per hari. Hubungi admin spreadsheet jika ingin
					menghapus data hari ini dan input ulang.
				</p>
			</div>
		{:else}
		<!-- Step indicator -->
		<div class="step-indicator">
			{#each Array(totalSteps) as _, i}
				<button
					type="button"
					class="step-dot"
					class:active={i + 1 === step}
					class:done={i + 1 < step}
					onclick={() => {
						if (i + 1 < step) step = i + 1;
					}}
					aria-label="Langkah {i + 1}"
				>
					{i + 1}
				</button>
			{/each}
		</div>

		<div class="step-title">
			{#if step === 1}
				<h2>Absensi Karyawan</h2>
			{:else if step === 2}
				<h2>Pesanan Sales</h2>
				<p class="step-sub" class:warning={kekuranganTahu > 0}>{totalPesananText}</p>
			{:else}
				<h2>Konfirmasi &amp; Ringkasan</h2>
			{/if}
		</div>

		<main class="main">
			{#if isLoadingSaved}
				<div class="hint">⏳ Memuat data tersimpan...</div>
			{/if}
			{#if step === 1}
				<div class="card-list">
					{#each absensiKaryawan as karyawan (karyawan.nama)}
						<div class="card">
							<h3 class="card-name">{karyawan.nama}</h3>
							<div class="option-grid">
								{#each absensiOptions as opt}
									<button
										type="button"
										class="option-btn"
										class:active={karyawan.absensi === opt}
										onclick={() => setAbsensi(karyawan.nama, opt)}
									>
										{karyawan.absensi === opt ? '✅' : ''} {opt.toUpperCase()}
									</button>
								{/each}
							</div>
						</div>
					{/each}
				</div>

				<div class="custom-form">
					<button
						type="button"
						class="btn-add"
						onclick={() => (showCustomPegawai = !showCustomPegawai)}
					>
						{showCustomPegawai ? 'Tutup Form' : 'Tambah Pegawai'}
					</button>
					{#if showCustomPegawai}
						<div class="custom-form-body">
							<div class="field">
								<label for="custom-pegawai-nama">Nama</label>
								<input
									id="custom-pegawai-nama"
									type="text"
									class="input"
									placeholder="Nama pegawai"
									bind:value={customNama}
									oninput={markDirty}
								/>
							</div>
							<div class="field">
								<label>Posisi</label>
								<div class="option-grid">
									{#each absensiOptions as opt}
										<button
											type="button"
											class="option-btn"
											class:active={customAbsensi === opt}
											onclick={() => {
												customAbsensi = opt;
												markDirty();
											}}
										>
											{customAbsensi === opt ? '✅' : ''} {opt.toUpperCase()}
										</button>
									{/each}
								</div>
							</div>
							<button
								type="button"
								class="btn-add"
								onclick={tambahPegawai}
								disabled={!customNama.trim() || !customAbsensi}
							>
								+ Tambah Pegawai
							</button>
						</div>
					{/if}
				</div>
			{:else if step === 2}
				<div class="searchbar">
					<input
						type="text"
						class="input search-input"
						placeholder="🔍 Cari nama sales..."
						bind:value={searchSales}
					/>
					{#if searchSales}
						<button class="search-clear" onclick={() => (searchSales = '')}>✕</button>
					{/if}
				</div>
				{#if filteredSales.length === 0}
					<div class="empty-section">Tidak ada nama yang cocok</div>
				{:else}
					<div class="sales-grid">
						{#each filteredSales as sales (sales.nama)}
							<div class="sales-card">
								<span class="sales-name">{sales.nama}</span>
								<input
									type="text"
									inputmode="numeric"
									class="sales-input"
									placeholder="0"
									value={sales.pesanan === 0 ? '' : sales.pesanan}
									oninput={(e) =>
										updatePesanan(sales.nama, (e.target as HTMLInputElement).value)}
								/>
							</div>
						{/each}
					</div>
				{/if}

				<div class="custom-form">
					<button
						type="button"
						class="btn-add"
						onclick={() => (showCustomPelanggan = !showCustomPelanggan)}
					>
						{showCustomPelanggan ? 'Tutup Form' : '(pelanggan baru)'}
					</button>
					{#if showCustomPelanggan}
						<div class="custom-form-body">
							<div class="field">
								<label for="custom-pelanggan-nama">Nama</label>
								<input
									id="custom-pelanggan-nama"
									type="text"
									class="input"
									placeholder="Nama pelanggan"
									bind:value={customPelangganNama}
									oninput={markDirty}
								/>
							</div>
							<div class="field">
								<label for="custom-pelanggan-tahu">Tahu</label>
								<input
									id="custom-pelanggan-tahu"
									type="text"
									inputmode="numeric"
									class="input"
									placeholder="Jumlah tahu"
									value={customPelangganTahu}
									oninput={(e) =>
										updateCustomPelangganTahu((e.target as HTMLInputElement).value)}
								/>
							</div>
							<button
								type="button"
								class="btn-add"
								onclick={tambahPelangganBaru}
								disabled={!customPelangganNama.trim() || !customPelangganTahu.trim()}
							>
								+ Tambah Pelanggan
							</button>
						</div>
					{/if}
				</div>

				<div class="custom-form">
					<button
						type="button"
						class="btn-add"
						onclick={() => (showKerusakan = !showKerusakan)}
					>
						{showKerusakan ? 'Tutup Form' : 'Pencatatan Kerusakan'}
					</button>
					{#if showKerusakan}
						<div class="custom-form-body">
							<p class="damage-note">
								Jumlah rusak ikut dihitung dalam total kebutuhan produksi.
							</p>
							<div class="field">
								<label for="tahu-rusak">Rusak</label>
								<input
									id="tahu-rusak"
									type="text"
									inputmode="numeric"
									class="input"
									placeholder="Jumlah tahu rusak"
									value={kerusakanRusak}
									oninput={(e) => updateRusak((e.target as HTMLInputElement).value)}
								/>
							</div>
							<div class="field">
								<label for="tahu-keterangan">Keterangan</label>
								<input
									id="tahu-keterangan"
									type="text"
									class="input"
									placeholder="Keterangan"
									bind:value={kerusakanKeterangan}
									oninput={markDirty}
								/>
							</div>
						</div>
					{/if}
				</div>
			{:else}
				<div class="summary">
					<div class="summary-card">
						<h3>Tanggal &amp; Pabrik</h3>
						<p>{formatDisplayDate(selectedDate)}</p>
						<p>Pabrik: <strong>{selectedPabrikName}</strong></p>
					</div>

					<div class="summary-card">
						<h3>Absensi Karyawan</h3>
						<ul>
							{#each absensiKaryawan as k}
								<li><span>{k.nama}</span><strong>{k.absensi || '-'}</strong></li>
							{/each}
						</ul>
					</div>

					<div class="summary-card">
						<h3>Pesanan Sales</h3>
						{#if salesOrder.every((s) => s.pesanan === 0)}
							<p class="muted">Semua pesanan 0</p>
						{:else}
							<ul>
								{#each salesOrder.filter((s) => s.pesanan > 0) as sales}
									<li>
										<span>{sales.nama}</span>
										<strong>{sales.pesanan.toLocaleString('id-ID')}</strong>
									</li>
								{/each}
							</ul>
						{/if}
						<div class="summary-total">
							{totalPesananText}
						</div>
					</div>

					<div class="summary-card">
						<h3>Kerusakan</h3>
						{#if !kerusakanRusak.trim() && !kerusakanKeterangan.trim()}
							<p class="muted">Tidak ada kerusakan</p>
						{:else}
							<p>Rusak: <strong>{kerusakanRusak || '-'}</strong></p>
							<p>Keterangan: <strong>{kerusakanKeterangan || '-'}</strong></p>
						{/if}
					</div>
				</div>
			{/if}
		</main>

		<!-- Fixed bottom navigation -->
		<div class="bottom-bar">
			<div class="bottom-inner">
				<button
					class="nav-btn prev"
					onclick={prevStep}
					disabled={step === 1}
				>
					Sebelumnya
				</button>
				{#if step < totalSteps}
					<button
						class="nav-btn next"
						onclick={nextStep}
						disabled={isNextBtnDisabled || isLoadingSaved}
					>
						Selanjutnya
					</button>
				{:else}
					<button
						class="nav-btn save"
						onclick={handleSave}
						disabled={isSaving || isLoadingSaved}
					>
						{isSaving ? 'Menyimpan...' : 'Simpan'}
					</button>
				{/if}
			</div>
		</div>
		{/if}

		{#if toast}
			<div class="toast">{toast}</div>
		{/if}
	{/if}
</div>

<style>
	.app {
		max-width: 480px;
		margin: 0 auto;
		padding: 1rem 1rem 6.5rem;
		min-height: 100vh;
	}

	.loading {
		text-align: center;
		color: #888;
		padding: 3rem 1rem;
		font-size: 1rem;
	}

	.error-box {
		text-align: center;
		color: #F44336;
		padding: 3rem 1rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
	}

	.retry-btn {
		padding: 0.6rem 1.5rem;
		background: #4CAF50;
		color: #fff;
		border: none;
		border-radius: 8px;
		font-weight: 700;
	}

	.header {
		padding: 0.75rem 0;
		text-align: center;
	}

	.header h1 {
		font-size: 1.25rem;
		color: #ffffff;
		margin-bottom: 0.25rem;
	}

	.pabrik-badge {
		display: inline-block;
		margin: 0.35rem 0 0.25rem;
		padding: 0.2rem 0.75rem;
		background: #1a2a1a;
		border: 1px solid #4CAF50;
		border-radius: 999px;
		color: #4CAF50;
		font-size: 0.8rem;
		font-weight: 700;
	}

	.date-display {
		font-size: 0.9rem;
		color: #888;
	}

	.updated-info {
		font-size: 0.75rem;
		color: #555;
		margin-top: 0.2rem;
	}

	/* Data sudah diinput */
	.locked-box {
		margin-top: 2rem;
		text-align: center;
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 14px;
		padding: 2rem 1.25rem;
	}

	.locked-icon {
		font-size: 2.5rem;
		margin-bottom: 0.5rem;
	}

	.locked-box h2 {
		font-size: 1.2rem;
		color: #FF9800;
		margin-bottom: 0.75rem;
	}

	.locked-box p {
		font-size: 0.9rem;
		color: #ccc;
		line-height: 1.5;
		margin-bottom: 0.4rem;
	}

	.locked-note {
		color: #888 !important;
		font-size: 0.8rem !important;
	}

	/* Step indicator */
	.step-indicator {
		display: flex;
		justify-content: center;
		gap: 0.5rem;
		margin: 0.25rem 0 0.75rem;
	}

	.step-dot {
		width: 30px;
		height: 30px;
		border-radius: 50%;
		border: 1px solid #333;
		background: #1e1e1e;
		color: #777;
		font-size: 0.8rem;
		font-weight: 700;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
	}

	.step-dot.active {
		background: #4CAF50;
		border-color: #4CAF50;
		color: #fff;
	}

	.step-dot.done {
		background: #1a2a1a;
		border-color: #4CAF50;
		color: #4CAF50;
	}

	.step-title {
		text-align: center;
		margin-bottom: 1rem;
	}

	.step-title h2 {
		font-size: 1.05rem;
		color: #fff;
	}

	.step-sub {
		font-size: 0.85rem;
		color: #888;
		margin-top: 0.2rem;
	}

	.step-sub.warning {
		color: #FF9800;
		font-weight: 700;
	}

	.main {
		padding-bottom: 1rem;
	}

	.input {
		width: 100%;
		padding: 0.6rem 0.8rem;
		background: #1e1e1e;
		color: #e0e0e0;
		border: 1px solid #444;
		border-radius: 8px;
		font-size: 0.95rem;
		outline: none;
	}

	.input:focus {
		border-color: #FF9800;
	}

	.input::placeholder {
		color: #666;
	}

	/* Form custom pegawai, pelanggan & kerusakan */
	.custom-form {
		margin-top: 1.25rem;
		padding: 1rem;
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 12px;
	}

	.custom-form-body {
		margin-top: 0.75rem;
	}

	.damage-note {
		font-size: 0.78rem;
		color: #888;
		margin-bottom: 0.75rem;
	}

	.btn-add {
		width: 100%;
		padding: 0.7rem;
		background: #2a2a2a;
		color: #FF9800;
		border: 1px dashed #555;
		border-radius: 10px;
		font-weight: 700;
		font-size: 0.9rem;
		-webkit-tap-highlight-color: transparent;
	}

	.btn-add:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.field {
		margin-bottom: 0.75rem;
	}

	.field:last-child {
		margin-bottom: 0;
	}

	.field label {
		display: block;
		font-size: 0.8rem;
		color: #888;
		margin-bottom: 0.35rem;
	}

	.hint {
		text-align: center;
		color: #888;
		font-size: 0.85rem;
		margin-top: 1rem;
	}

	/* Cards */
	.card-list {
		display: flex;
		flex-direction: column;
		gap: 0.85rem;
	}

	.card {
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 12px;
		padding: 1rem;
	}

	.card-name {
		font-size: 1.05rem;
		font-weight: 700;
		color: #fff;
		margin-bottom: 0.75rem;
	}

	.option-grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.5rem;
	}

	.option-btn {
		padding: 0.65rem 0.35rem;
		background: #1a1a1a;
		color: #999;
		border: 1px solid #333;
		border-radius: 8px;
		font-size: 0.75rem;
		font-weight: 700;
		-webkit-tap-highlight-color: transparent;
	}

	.option-btn.active {
		background: #1a2a1a;
		border-color: #4CAF50;
		color: #fff;
	}

	.empty-section {
		text-align: center;
		color: #555;
		padding: 1rem;
		font-size: 0.9rem;
	}

	/* Sales */
	.searchbar {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.75rem;
	}

	.search-input {
		flex: 1;
	}

	.search-clear {
		padding: 0.55rem 0.7rem;
		background: #333;
		color: #aaa;
		border: none;
		border-radius: 8px;
		font-size: 0.85rem;
	}

	.sales-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.6rem;
	}

	.sales-card {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 10px;
		padding: 0.55rem 0.65rem;
	}

	.sales-name {
		flex: 1;
		min-width: 0;
		font-size: 0.8rem;
		font-weight: 700;
		color: #e0e0e0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.sales-input {
		width: 58px;
		flex-shrink: 0;
		padding: 0.35rem 0.25rem;
		background: #121212;
		color: #fff;
		border: 1px solid #444;
		border-radius: 6px;
		font-size: 0.9rem;
		font-weight: 700;
		text-align: center;
		outline: none;
	}

	.sales-input:focus {
		border-color: #FF9800;
	}

	/* Summary */
	.summary {
		display: flex;
		flex-direction: column;
		gap: 0.85rem;
	}

	.summary-card {
		background: #1e1e1e;
		border: 1px solid #333;
		border-radius: 12px;
		padding: 1rem;
	}

	.summary-card h3 {
		font-size: 0.95rem;
		color: #FF9800;
		margin-bottom: 0.6rem;
	}

	.summary-card p {
		font-size: 0.9rem;
		color: #ccc;
		margin-bottom: 0.25rem;
	}

	.summary-card ul {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}

	.summary-card li {
		display: flex;
		justify-content: space-between;
		gap: 0.75rem;
		font-size: 0.88rem;
		color: #ccc;
		padding: 0.3rem 0.45rem;
		background: rgba(255, 255, 255, 0.04);
		border-radius: 6px;
	}

	.summary-card li strong {
		color: #fff;
	}

	.summary-total {
		margin-top: 0.65rem;
		padding-top: 0.6rem;
		border-top: 1px solid #333;
		font-size: 0.9rem;
		font-weight: 700;
		color: #4CAF50;
	}

	.muted {
		color: #777 !important;
		font-size: 0.85rem !important;
	}

	/* Bottom nav */
	.bottom-bar {
		position: fixed;
		left: 0;
		bottom: 0;
		width: 100%;
		background: #181818;
		border-top: 1px solid #333;
		z-index: 50;
		padding: 0.75rem 1rem;
		box-shadow: 0 -2px 12px rgba(0, 0, 0, 0.5);
	}

	.bottom-inner {
		max-width: 480px;
		margin: 0 auto;
		display: flex;
		gap: 0.75rem;
	}

	.nav-btn {
		flex: 1;
		padding: 0.75rem 0.5rem;
		border-radius: 10px;
		border: none;
		font-size: 0.88rem;
		font-weight: 700;
		-webkit-tap-highlight-color: transparent;
	}

	.nav-btn.prev {
		background: #2a2a2a;
		color: #ccc;
	}

	.nav-btn.next {
		background: #FF9800;
		color: #121212;
	}

	.nav-btn.save {
		background: #4CAF50;
		color: #fff;
	}

	.nav-btn:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.nav-btn:active:not(:disabled) {
		opacity: 0.85;
	}

	/* Toast */
	.toast {
		position: fixed;
		bottom: 5.5rem;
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
