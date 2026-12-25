<script lang="ts">
	import FeatureRequestAdminCard from '$lib/components/FeatureRequestAdminCard.svelte';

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

	let { data } = $props();
	let requests = $state<FeatureRequestItem[]>((data.requests || []) as FeatureRequestItem[]);

	function handleUpdated(updated: FeatureRequestItem) {
		requests = requests.map((req) => (req.id === updated.id ? updated : req));
	}
</script>

<div class="app">
	<header class="header">
		<div class="header-top">
			<div>
				<h1>Review Feature Request</h1>
				<p>Tinjau, ubah, dan siapkan prompt untuk AI OpenCode.</p>
			</div>
			<button type="button" class="refresh-btn" onclick={() => location.reload()}>
				Muat Ulang
			</button>
		</div>
	</header>

	<main class="main">
		{#if requests.length === 0}
			<div class="empty-box">Belum ada permintaan dari pengguna.</div>
		{:else}
			<div class="count-line">{requests.length} permintaan</div>
			<div class="request-list">
				{#each requests as request (request.id)}
					<FeatureRequestAdminCard {request} onUpdated={handleUpdated} />
				{/each}
			</div>
		{/if}
	</main>
</div>

<style>
	.app {
		max-width: 760px;
		margin: 0 auto;
		padding: 1rem 1rem 3rem;
		min-height: 100vh;
	}

	.header {
		position: sticky;
		top: 0;
		z-index: 20;
		margin: 0 -1rem 1rem;
		padding: 0.9rem 1rem;
		background: rgba(18, 18, 18, 0.97);
		backdrop-filter: blur(8px);
		border-bottom: 1px solid #2a2a2a;
	}

	.header-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
	}

	.header h1 {
		font-size: 1.25rem;
		color: #fff;
		margin-bottom: 0.15rem;
	}

	.header p {
		font-size: 0.78rem;
		color: #888;
	}

	.refresh-btn {
		flex-shrink: 0;
		padding: 0.5rem 0.75rem;
		background: #2a2a2a;
		color: #ff9800;
		border: 1px solid #444;
		border-radius: 8px;
		font-size: 0.78rem;
		font-weight: 700;
		-webkit-tap-highlight-color: transparent;
	}

	.refresh-btn:active {
		background: #333;
	}

	.main {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.count-line {
		font-size: 0.75rem;
		color: #666;
	}

	.empty-box {
		text-align: center;
		color: #777;
		padding: 3rem 1rem;
		background: #1a1a1a;
		border: 1px solid #2a2a2a;
		border-radius: 12px;
		font-size: 0.9rem;
	}

	.request-list {
		display: flex;
		flex-direction: column;
		gap: 0.85rem;
	}
</style>
