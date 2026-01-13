<script lang="ts">
	import { auth } from '$lib/stores/auth';
	import * as api from '$lib/api';
	import { goto } from '$app/navigation';

	let name = $state('');
	let classificationPrompt = $state('');
	let labelsRequired = $state(3);
	let webhookUrl = $state('');
	let error = $state('');
	let loading = $state(false);

	async function handleSubmit(e: Event) {
		e.preventDefault();
		if (!$auth.currentOrg) return;

		error = '';
		loading = true;

		try {
			const data = await api.createProject($auth.currentOrg.slug, {
				name,
				classificationPrompt,
				labelsRequired,
				webhookUrl: webhookUrl || undefined,
			});
			goto(`/dashboard/projects/${data.project.slug}`);
		} catch (err: any) {
			error = err.message || 'Failed to create project';
		} finally {
			loading = false;
		}
	}
</script>

<svelte:head>
	<title>New Project - Proof of Spend</title>
</svelte:head>

<div class="max-w-2xl">
	<div class="mb-8">
		<a href="/dashboard" class="text-sm text-indigo-600 hover:text-indigo-500">
			&larr; Back to projects
		</a>
		<h1 class="mt-2 text-2xl font-bold text-gray-900">Create New Project</h1>
	</div>

	<form onsubmit={handleSubmit} class="bg-white shadow-sm rounded-lg p-6 space-y-6">
		{#if error}
			<div class="rounded-md bg-red-50 p-4">
				<p class="text-sm text-red-700">{error}</p>
			</div>
		{/if}

		<div>
			<label for="name" class="block text-sm font-medium text-gray-700">Project name</label>
			<input
				id="name"
				type="text"
				required
				bind:value={name}
				class="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
				placeholder="Image Classification"
			/>
		</div>

		<div>
			<label for="classificationPrompt" class="block text-sm font-medium text-gray-700">
				Classification prompt
			</label>
			<p class="text-xs text-gray-500 mb-1">
				This is shown to labelers along with each image/content.
			</p>
			<textarea
				id="classificationPrompt"
				required
				rows="4"
				bind:value={classificationPrompt}
				class="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
				placeholder="Classify this image as one of: cat, dog, bird, other"
			></textarea>
		</div>

		<div>
			<label for="labelsRequired" class="block text-sm font-medium text-gray-700">
				Labels required per task
			</label>
			<p class="text-xs text-gray-500 mb-1">
				Number of independent labels needed before consensus is calculated.
			</p>
			<input
				id="labelsRequired"
				type="number"
				min="1"
				max="10"
				bind:value={labelsRequired}
				class="mt-1 block w-32 px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
			/>
		</div>

		<div>
			<label for="webhookUrl" class="block text-sm font-medium text-gray-700">
				Webhook URL (optional)
			</label>
			<p class="text-xs text-gray-500 mb-1">
				Receive a POST request when a task is fully labeled.
			</p>
			<input
				id="webhookUrl"
				type="url"
				bind:value={webhookUrl}
				class="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
				placeholder="https://api.yoursite.com/webhooks/labeled"
			/>
		</div>

		<div class="flex justify-end space-x-3 pt-4 border-t">
			<a
				href="/dashboard"
				class="px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
			>
				Cancel
			</a>
			<button
				type="submit"
				disabled={loading}
				class="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
			>
				{loading ? 'Creating...' : 'Create Project'}
			</button>
		</div>
	</form>
</div>
