<script lang="ts">
	import { auth } from '$lib/stores/auth';
	import * as api from '$lib/api';
	import type { Project, ProjectStats, Task } from '$lib/api';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';

	let project = $state<Project | null>(null);
	let stats = $state<ProjectStats | null>(null);
	let tasks = $state<Task[]>([]);
	let loading = $state(true);
	let tasksLoading = $state(false);
	let error = $state('');

	let activeTab = $state<'overview' | 'tasks' | 'upload' | 'settings'>('overview');
	let statusFilter = $state('');

	// Upload state
	let uploadUrls = $state('');
	let uploadLoading = $state(false);
	let uploadResult = $state<{ created: number; duplicatesSkipped: number; sizeExceeded: number; total: number } | null>(null);

	// Delete state
	let showDeleteModal = $state(false);
	let deleteLoading = $state(false);

	async function loadProject() {
		if (!$auth.currentOrg) return;

		loading = true;
		error = '';

		try {
			const data = await api.getProject($auth.currentOrg.slug, $page.params.slug);
			project = data.project;
			stats = data.stats;
		} catch (err: any) {
			error = err.message || 'Failed to load project';
		} finally {
			loading = false;
		}
	}

	async function loadTasks() {
		if (!$auth.currentOrg || !project) return;

		tasksLoading = true;

		try {
			const data = await api.getTasks($auth.currentOrg.slug, project.slug, {
				status: statusFilter || undefined,
				limit: 100,
			});
			tasks = data.tasks;
		} catch (err: any) {
			console.error('Failed to load tasks:', err);
		} finally {
			tasksLoading = false;
		}
	}

	async function handleUpload(e: Event) {
		e.preventDefault();
		if (!$auth.currentOrg || !project) return;

		uploadLoading = true;
		uploadResult = null;

		try {
			const urls = uploadUrls
				.split('\n')
				.map((u) => u.trim())
				.filter((u) => u.length > 0);

			if (urls.length === 0) return;

			const result = await api.uploadTasks(
				$auth.currentOrg.slug,
				project.slug,
				urls.map((contentUrl) => ({ contentUrl }))
			);
			uploadResult = result;
			uploadUrls = '';
			loadProject();
		} catch (err: any) {
			console.error('Upload failed:', err);
		} finally {
			uploadLoading = false;
		}
	}

	async function handleDelete() {
		if (!$auth.currentOrg || !project) return;

		deleteLoading = true;

		try {
			await api.deleteProject($auth.currentOrg.slug, project.slug);
			goto('/dashboard');
		} catch (err: any) {
			console.error('Delete failed:', err);
		} finally {
			deleteLoading = false;
		}
	}

	$effect(() => {
		if ($auth.currentOrg && $page.params.slug) {
			loadProject();
		}
	});

	$effect(() => {
		if (activeTab === 'tasks' && project) {
			loadTasks();
		}
	});
</script>

<svelte:head>
	<title>{project?.name || 'Project'} - Proof of Spend</title>
</svelte:head>

{#if loading}
	<div class="text-center py-12">
		<div class="animate-pulse text-gray-500">Loading project...</div>
	</div>
{:else if error}
	<div class="rounded-md bg-red-50 p-4">
		<p class="text-sm text-red-700">{error}</p>
	</div>
{:else if project && stats}
	<div>
		<!-- Header -->
		<div class="mb-8">
			<a href="/dashboard" class="text-sm text-indigo-600 hover:text-indigo-500">
				&larr; Back to projects
			</a>
			<h1 class="mt-2 text-2xl font-bold text-gray-900">{project.name}</h1>
			<p class="text-sm text-gray-500">/{project.slug}</p>
		</div>

		<!-- Tabs -->
		<div class="border-b border-gray-200 mb-6">
			<nav class="-mb-px flex space-x-8">
				{#each [
					{ id: 'overview', label: 'Overview' },
					{ id: 'tasks', label: 'Tasks' },
					{ id: 'upload', label: 'Upload' },
					{ id: 'settings', label: 'Settings' },
				] as tab}
					<button
						type="button"
						onclick={() => activeTab = tab.id as typeof activeTab}
						class="py-4 px-1 border-b-2 font-medium text-sm {activeTab === tab.id
							? 'border-indigo-500 text-indigo-600'
							: 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}"
					>
						{tab.label}
					</button>
				{/each}
			</nav>
		</div>

		<!-- Overview Tab -->
		{#if activeTab === 'overview'}
			<div class="grid gap-6 md:grid-cols-2 lg:grid-cols-4 mb-8">
				<div class="bg-white rounded-lg shadow-sm border p-6">
					<div class="text-sm font-medium text-gray-500">Total Tasks</div>
					<div class="mt-2 text-3xl font-semibold text-gray-900">{stats.total}</div>
				</div>
				<div class="bg-white rounded-lg shadow-sm border p-6">
					<div class="text-sm font-medium text-gray-500">Pending</div>
					<div class="mt-2 text-3xl font-semibold text-yellow-600">{stats.pending}</div>
				</div>
				<div class="bg-white rounded-lg shadow-sm border p-6">
					<div class="text-sm font-medium text-gray-500">Labeled</div>
					<div class="mt-2 text-3xl font-semibold text-green-600">{stats.labeled}</div>
				</div>
				<div class="bg-white rounded-lg shadow-sm border p-6">
					<div class="text-sm font-medium text-gray-500">Total Labels</div>
					<div class="mt-2 text-3xl font-semibold text-indigo-600">{stats.totalLabels}</div>
				</div>
			</div>

			{#if stats.total > 0}
				<div class="bg-white rounded-lg shadow-sm border p-6 mb-8">
					<h3 class="text-sm font-medium text-gray-700 mb-4">Progress</h3>
					<div class="w-full bg-gray-200 rounded-full h-4">
						<div
							class="bg-green-500 h-4 rounded-full transition-all"
							style="width: {(stats.labeled / stats.total) * 100}%"
						></div>
					</div>
					<p class="mt-2 text-sm text-gray-600">
						{stats.labeled} of {stats.total} tasks labeled ({Math.round((stats.labeled / stats.total) * 100)}%)
					</p>
				</div>
			{/if}

			<div class="bg-white rounded-lg shadow-sm border p-6">
				<h3 class="text-sm font-medium text-gray-700 mb-4">Classification Prompt</h3>
				<pre class="bg-gray-50 rounded p-4 text-sm text-gray-800 whitespace-pre-wrap">{project.classificationPrompt}</pre>
			</div>

		<!-- Tasks Tab -->
		{:else if activeTab === 'tasks'}
			<div class="mb-4 flex items-center space-x-4">
				<select
					bind:value={statusFilter}
					onchange={() => loadTasks()}
					class="px-3 py-2 border border-gray-300 rounded-md shadow-sm text-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
				>
					<option value="">All status</option>
					<option value="pending">Pending</option>
					<option value="in_progress">In Progress</option>
					<option value="labeled">Labeled</option>
				</select>

				<button
					type="button"
					onclick={() => loadTasks()}
					class="px-3 py-2 text-sm text-indigo-600 hover:text-indigo-500"
				>
					Refresh
				</button>
			</div>

			{#if tasksLoading}
				<div class="text-center py-8">
					<div class="animate-pulse text-gray-500">Loading tasks...</div>
				</div>
			{:else if tasks.length === 0}
				<div class="text-center py-12 bg-white rounded-lg border-2 border-dashed border-gray-300">
					<p class="text-gray-500">No tasks found</p>
				</div>
			{:else}
				<div class="bg-white rounded-lg shadow-sm border overflow-hidden">
					<table class="min-w-full divide-y divide-gray-200">
						<thead class="bg-gray-50">
							<tr>
								<th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Content</th>
								<th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
								<th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Labels</th>
								<th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Consensus</th>
							</tr>
						</thead>
						<tbody class="bg-white divide-y divide-gray-200">
							{#each tasks as task}
								<tr>
									<td class="px-6 py-4 whitespace-nowrap">
										{#if task.contentType === 'image'}
											<img src={task.contentUrl} alt="" class="h-12 w-12 object-cover rounded" />
										{:else}
											<span class="text-sm text-gray-500 truncate max-w-xs block">{task.contentUrl}</span>
										{/if}
									</td>
									<td class="px-6 py-4 whitespace-nowrap">
										<span class="px-2 py-1 text-xs font-medium rounded-full {
											task.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
											task.status === 'labeled' ? 'bg-green-100 text-green-800' :
											'bg-gray-100 text-gray-800'
										}">
											{task.status}
										</span>
									</td>
									<td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
										{task.labelsCount} / {project.labelsRequired}
									</td>
									<td class="px-6 py-4 whitespace-nowrap text-sm">
										{#if task.consensusLabel}
											<span class="font-medium text-gray-900">{task.consensusLabel}</span>
											{#if task.consensusConfidence}
												<span class="text-gray-500 ml-1">({Math.round(task.consensusConfidence * 100)}%)</span>
											{/if}
										{:else}
											<span class="text-gray-400">-</span>
										{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}

		<!-- Upload Tab -->
		{:else if activeTab === 'upload'}
			<div class="max-w-2xl">
				<form onsubmit={handleUpload} class="bg-white rounded-lg shadow-sm border p-6 space-y-6">
					<div>
						<label for="urls" class="block text-sm font-medium text-gray-700">
							Image/Content URLs
						</label>
						<p class="text-xs text-gray-500 mb-2">
							Enter one URL per line. Duplicates will be skipped.
						</p>
						<textarea
							id="urls"
							rows="10"
							bind:value={uploadUrls}
							class="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 font-mono text-sm"
							placeholder="https://example.com/image1.jpg&#10;https://example.com/image2.jpg&#10;https://example.com/image3.jpg"
						></textarea>
					</div>

					{#if uploadResult}
						<div class="rounded-md bg-green-50 p-4">
							<p class="text-sm text-green-700">
								Uploaded {uploadResult.created} tasks.
								{#if uploadResult.duplicatesSkipped > 0}
									Skipped {uploadResult.duplicatesSkipped} duplicates.
								{/if}
								{#if uploadResult.sizeExceeded > 0}
									{uploadResult.sizeExceeded} exceeded size limit.
								{/if}
							</p>
						</div>
					{/if}

					<button
						type="submit"
						disabled={uploadLoading || !uploadUrls.trim()}
						class="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
					>
						{uploadLoading ? 'Uploading...' : 'Upload Tasks'}
					</button>
				</form>
			</div>

		<!-- Settings Tab -->
		{:else if activeTab === 'settings'}
			<div class="max-w-2xl space-y-6">
				<div class="bg-white rounded-lg shadow-sm border p-6">
					<h3 class="text-lg font-medium text-gray-900 mb-4">Project Settings</h3>

					<dl class="space-y-4">
						<div>
							<dt class="text-sm font-medium text-gray-500">Labels Required</dt>
							<dd class="mt-1 text-sm text-gray-900">{project.labelsRequired}</dd>
						</div>
						<div>
							<dt class="text-sm font-medium text-gray-500">Auto Delete After Labels</dt>
							<dd class="mt-1 text-sm text-gray-900">{project.autoDeleteAfterLabels ? 'Yes' : 'No'}</dd>
						</div>
						{#if project.webhookUrl}
							<div>
								<dt class="text-sm font-medium text-gray-500">Webhook URL</dt>
								<dd class="mt-1 text-sm text-gray-900 font-mono">{project.webhookUrl}</dd>
							</div>
						{/if}
					</dl>
				</div>

				<div class="bg-white rounded-lg shadow-sm border p-6 border-red-200">
					<h3 class="text-lg font-medium text-red-600 mb-4">Danger Zone</h3>
					<p class="text-sm text-gray-600 mb-4">
						Deleting this project will permanently remove all tasks and labels.
					</p>
					<button
						type="button"
						onclick={() => showDeleteModal = true}
						class="px-4 py-2 border border-red-300 rounded-md text-sm font-medium text-red-700 bg-white hover:bg-red-50"
					>
						Delete Project
					</button>
				</div>
			</div>
		{/if}
	</div>

	<!-- Delete Modal -->
	{#if showDeleteModal}
		<div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
			<div class="bg-white rounded-lg p-6 max-w-md w-full mx-4">
				<h3 class="text-lg font-medium text-gray-900 mb-4">Delete Project</h3>
				<p class="text-sm text-gray-600 mb-6">
					Are you sure you want to delete "{project.name}"? This action cannot be undone.
				</p>
				<div class="flex justify-end space-x-3">
					<button
						type="button"
						onclick={() => showDeleteModal = false}
						class="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
					>
						Cancel
					</button>
					<button
						type="button"
						onclick={handleDelete}
						disabled={deleteLoading}
						class="px-4 py-2 border border-transparent rounded-md text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-50"
					>
						{deleteLoading ? 'Deleting...' : 'Delete'}
					</button>
				</div>
			</div>
		</div>
	{/if}
{/if}
