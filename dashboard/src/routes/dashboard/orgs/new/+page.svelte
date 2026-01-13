<script lang="ts">
	import { auth } from '$lib/stores/auth';
	import * as api from '$lib/api';
	import { goto } from '$app/navigation';

	let name = $state('');
	let error = $state('');
	let loading = $state(false);

	async function handleSubmit(e: Event) {
		e.preventDefault();
		error = '';
		loading = true;

		try {
			const data = await api.createOrg(name);
			auth.addOrg({ ...data.org, role: 'owner' });
			goto('/dashboard');
		} catch (err: any) {
			error = err.message || 'Failed to create organization';
		} finally {
			loading = false;
		}
	}
</script>

<svelte:head>
	<title>New Organization - Proof of Spend</title>
</svelte:head>

<div class="max-w-md">
	<div class="mb-8">
		<a href="/dashboard" class="text-sm text-indigo-600 hover:text-indigo-500">
			&larr; Back to dashboard
		</a>
		<h1 class="mt-2 text-2xl font-bold text-gray-900">Create Organization</h1>
	</div>

	<form onsubmit={handleSubmit} class="bg-white shadow-sm rounded-lg p-6 space-y-6">
		{#if error}
			<div class="rounded-md bg-red-50 p-4">
				<p class="text-sm text-red-700">{error}</p>
			</div>
		{/if}

		<div>
			<label for="name" class="block text-sm font-medium text-gray-700">Organization name</label>
			<input
				id="name"
				type="text"
				required
				bind:value={name}
				class="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
				placeholder="Acme Inc"
			/>
		</div>

		<div class="flex justify-end space-x-3">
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
				{loading ? 'Creating...' : 'Create'}
			</button>
		</div>
	</form>
</div>
