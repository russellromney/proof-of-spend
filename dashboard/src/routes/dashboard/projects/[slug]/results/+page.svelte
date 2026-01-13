<script lang="ts">
	import { auth } from '$lib/stores/auth';
	import * as api from '$lib/api';
	import type { LabeledResult } from '$lib/api';
	import { page } from '$app/stores';

	let results = $state<LabeledResult[]>([]);
	let loading = $state(true);
	let error = $state('');

	async function loadResults() {
		if (!$auth.currentOrg) return;

		loading = true;
		error = '';

		try {
			const data = await api.getResults($auth.currentOrg.slug, $page.params.slug);
			results = data.results;
		} catch (err: any) {
			error = err.message || 'Failed to load results';
		} finally {
			loading = false;
		}
	}

	function downloadCSV() {
		const headers = ['task_id', 'content_url', 'consensus_label', 'confidence', 'labeled_at'];
		const rows = results.map((r) => [
			r.taskId,
			r.contentUrl,
			r.consensusLabel,
			r.consensusConfidence,
			r.labeledAt,
		]);

		const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
		const blob = new Blob([csv], { type: 'text/csv' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `${$page.params.slug}-results.csv`;
		a.click();
		URL.revokeObjectURL(url);
	}

	function downloadJSON() {
		const json = JSON.stringify(results, null, 2);
		const blob = new Blob([json], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `${$page.params.slug}-results.json`;
		a.click();
		URL.revokeObjectURL(url);
	}

	$effect(() => {
		if ($auth.currentOrg && $page.params.slug) {
			loadResults();
		}
	});
</script>

<svelte:head>
	<title>Results - Proof of Spend</title>
</svelte:head>

<div>
	<div class="mb-8">
		<a href="/dashboard/projects/{$page.params.slug}" class="text-sm text-indigo-600 hover:text-indigo-500">
			&larr; Back to project
		</a>
		<h1 class="mt-2 text-2xl font-bold text-gray-900">Export Results</h1>
	</div>

	{#if loading}
		<div class="text-center py-12">
			<div class="animate-pulse text-gray-500">Loading results...</div>
		</div>
	{:else if error}
		<div class="rounded-md bg-red-50 p-4">
			<p class="text-sm text-red-700">{error}</p>
		</div>
	{:else if results.length === 0}
		<div class="text-center py-12 bg-white rounded-lg border-2 border-dashed border-gray-300">
			<p class="text-gray-500">No labeled results yet</p>
		</div>
	{:else}
		<div class="mb-6 flex space-x-4">
			<button
				type="button"
				onclick={downloadCSV}
				class="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
			>
				Download CSV
			</button>
			<button
				type="button"
				onclick={downloadJSON}
				class="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
			>
				Download JSON
			</button>
		</div>

		<div class="bg-white rounded-lg shadow-sm border overflow-hidden">
			<table class="min-w-full divide-y divide-gray-200">
				<thead class="bg-gray-50">
					<tr>
						<th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Content</th>
						<th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Consensus Label</th>
						<th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Confidence</th>
						<th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Labels</th>
					</tr>
				</thead>
				<tbody class="bg-white divide-y divide-gray-200">
					{#each results as result}
						<tr>
							<td class="px-6 py-4">
								<img src={result.contentUrl} alt="" class="h-16 w-16 object-cover rounded" />
							</td>
							<td class="px-6 py-4 whitespace-nowrap">
								<span class="font-medium text-gray-900">{result.consensusLabel}</span>
							</td>
							<td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
								{Math.round(result.consensusConfidence * 100)}%
							</td>
							<td class="px-6 py-4">
								<div class="flex flex-wrap gap-1">
									{#each result.labels as label}
										<span class="px-2 py-1 text-xs bg-gray-100 rounded">
											{label.labelValue}
											<span class="text-gray-400">({label.provider})</span>
										</span>
									{/each}
								</div>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>
