<script lang="ts">
	import { auth } from '$lib/stores/auth';
	import * as api from '$lib/api';
	import type { ProjectWithCounts } from '$lib/api';
	import { onMount } from 'svelte';

	let projects = $state<ProjectWithCounts[]>([]);
	let loading = $state(true);
	let error = $state('');

	async function loadProjects() {
		if (!$auth.currentOrg) return;

		loading = true;
		error = '';

		try {
			const data = await api.getProjects($auth.currentOrg.slug);
			projects = data.projects;
		} catch (err: any) {
			error = err.message || 'Failed to load projects';
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		if ($auth.currentOrg) {
			loadProjects();
		}
	});
</script>

<svelte:head>
	<title>Dashboard - Proof of Spend</title>
</svelte:head>

<div>
	<!-- Header -->
	<div class="flex items-center justify-between mb-8">
		<div>
			<h1 class="text-2xl font-bold text-gray-900">Projects</h1>
			{#if $auth.currentOrg}
				<p class="text-sm text-gray-600">{$auth.currentOrg.name}</p>
			{/if}
		</div>
		<a
			href="/dashboard/projects/new"
			class="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700"
		>
			New Project
		</a>
	</div>

	{#if loading}
		<div class="text-center py-12">
			<div class="animate-pulse text-gray-500">Loading projects...</div>
		</div>
	{:else if error}
		<div class="rounded-md bg-red-50 p-4">
			<p class="text-sm text-red-700">{error}</p>
		</div>
	{:else if projects.length === 0}
		<div class="text-center py-12 bg-white rounded-lg border-2 border-dashed border-gray-300">
			<svg class="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
				<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 13h6m-3-3v6m-9 1V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
			</svg>
			<h3 class="mt-2 text-sm font-medium text-gray-900">No projects</h3>
			<p class="mt-1 text-sm text-gray-500">Get started by creating a new project.</p>
			<div class="mt-6">
				<a
					href="/dashboard/projects/new"
					class="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700"
				>
					Create Project
				</a>
			</div>
		</div>
	{:else}
		<div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
			{#each projects as project}
				<a
					href="/dashboard/projects/{project.slug}"
					class="block bg-white rounded-lg shadow-sm border border-gray-200 hover:shadow-md transition-shadow"
				>
					<div class="p-6">
						<h3 class="text-lg font-medium text-gray-900">{project.name}</h3>
						<p class="mt-1 text-sm text-gray-500">/{project.slug}</p>

						<div class="mt-4 grid grid-cols-3 gap-4 text-center">
							<div>
								<div class="text-2xl font-semibold text-gray-900">{project.taskCounts.total}</div>
								<div class="text-xs text-gray-500">Total</div>
							</div>
							<div>
								<div class="text-2xl font-semibold text-yellow-600">{project.taskCounts.pending}</div>
								<div class="text-xs text-gray-500">Pending</div>
							</div>
							<div>
								<div class="text-2xl font-semibold text-green-600">{project.taskCounts.labeled}</div>
								<div class="text-xs text-gray-500">Labeled</div>
							</div>
						</div>

						{#if project.taskCounts.total > 0}
							<div class="mt-4">
								<div class="w-full bg-gray-200 rounded-full h-2">
									<div
										class="bg-green-500 h-2 rounded-full"
										style="width: {(project.taskCounts.labeled / project.taskCounts.total) * 100}%"
									></div>
								</div>
								<p class="mt-1 text-xs text-gray-500 text-right">
									{Math.round((project.taskCounts.labeled / project.taskCounts.total) * 100)}% complete
								</p>
							</div>
						{/if}
					</div>
				</a>
			{/each}
		</div>
	{/if}
</div>
