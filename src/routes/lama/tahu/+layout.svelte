<script lang="ts">
	import { base } from '$app/paths';
	import './v1.css';
	import { COLORS } from '$lib/v1/colors';

	let { children } = $props();
	let menuOpen = $state(false);

	const routes = [
		{ name: 'Dashboard', path: `${base}/tempe/pesanan` },
		{ name: 'Tahu', path: `${base}/lama/tahu` }
	];
</script>

<div class="v1-root">
	<nav
		class="pixel-border fixed top-0 left-0 z-50 flex w-full items-center justify-between bg-[var(--color-white)] px-4 py-3"
		style="border-width:1.5px; box-shadow:0 2px 8px 0 rgba(34,40,49,0.04);"
	>
		<div class="flex items-center">
			<span
				class="text-lg font-bold tracking-wide"
				style="color:{COLORS.lightGreen};font-family:'Press Start 2P',monospace;">ezpr</span
			>
		</div>
		<button
			class="focus:outline-none ml-2 flex h-9 w-9 flex-col items-center justify-center rounded"
			aria-label="Menu"
			onclick={() => (menuOpen = !menuOpen)}
		>
			<span class="bg-[var(--color-black)] mb-1 block h-1 w-7 rounded"></span>
			<span class="bg-[var(--color-black)] mb-1 block h-1 w-7 rounded"></span>
			<span class="bg-[var(--color-black)] block h-1 w-7 rounded"></span>
		</button>
		{#if menuOpen}
			<div
				class="pixel-border animate-fade-in absolute top-16 right-4 z-50 flex w-44 flex-col bg-[var(--color-white)] py-3 shadow-lg"
			>
				{#each routes as route}
					<a
						href={route.path}
						class="hover:bg-[var(--color-lightGreen)] px-5 py-3 text-left text-sm font-bold transition rounded"
						style="color:{COLORS.black};font-family:'Press Start 2P',monospace;">{route.name}</a
					>
				{/each}
			</div>
		{/if}
	</nav>

	{@render children()}
</div>

<style>
	@keyframes fade-in {
		from {
			opacity: 0;
			transform: translateY(-10px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}
	.animate-fade-in {
		animation: fade-in 0.18s ease;
	}
</style>
