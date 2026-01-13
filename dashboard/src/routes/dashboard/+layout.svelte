<script lang="ts">
	import { auth } from '$lib/stores/auth';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';

	let { children } = $props();
	let showOrgDropdown = $state(false);

	async function handleLogout() {
		await auth.logout();
		goto('/login');
	}

	$effect(() => {
		if ($auth.initialized && !$auth.user) {
			goto('/login');
		}
	});
</script>

{#if !$auth.initialized || $auth.loading}
	<div class="min-h-screen flex items-center justify-center bg-gray-50">
		<div class="animate-pulse text-gray-500">Loading...</div>
	</div>
{:else if $auth.user}
	<div class="min-h-screen bg-gray-50">
		<!-- Top nav -->
		<nav class="bg-white shadow-sm border-b border-gray-200">
			<div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
				<div class="flex justify-between h-16">
					<div class="flex items-center">
						<a href="/dashboard" class="text-xl font-bold text-gray-900">
							Proof of Spend
						</a>

						{#if $auth.currentOrg}
							<span class="mx-3 text-gray-300">/</span>
							<div class="relative">
								<button
									type="button"
									onclick={() => showOrgDropdown = !showOrgDropdown}
									class="flex items-center text-sm font-medium text-gray-700 hover:text-gray-900"
								>
									{$auth.currentOrg.name}
									<svg class="ml-1 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
										<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
									</svg>
								</button>

								{#if showOrgDropdown}
									<div class="absolute left-0 mt-2 w-56 rounded-md shadow-lg bg-white ring-1 ring-black ring-opacity-5 z-50">
										<div class="py-1">
											{#each $auth.orgs as org}
												<button
													type="button"
													onclick={() => { auth.selectOrg(org); showOrgDropdown = false; goto('/dashboard'); }}
													class="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
													class:bg-gray-50={org.id === $auth.currentOrg?.id}
												>
													{org.name}
													<span class="text-xs text-gray-500 ml-2">({org.role})</span>
												</button>
											{/each}
											<hr class="my-1" />
											<a
												href="/dashboard/orgs/new"
												onclick={() => showOrgDropdown = false}
												class="block px-4 py-2 text-sm text-indigo-600 hover:bg-gray-100"
											>
												+ Create organization
											</a>
										</div>
									</div>
								{/if}
							</div>
						{/if}
					</div>

					<div class="flex items-center space-x-4">
						<span class="text-sm text-gray-600">{$auth.user.email}</span>
						<button
							type="button"
							onclick={handleLogout}
							class="text-sm text-gray-600 hover:text-gray-900"
						>
							Sign out
						</button>
					</div>
				</div>
			</div>
		</nav>

		<!-- Main content -->
		<main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
			{@render children()}
		</main>
	</div>
{/if}
