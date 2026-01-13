<script lang="ts">
	import { auth } from '$lib/stores/auth';
	import { goto } from '$app/navigation';

	$effect(() => {
		if ($auth.initialized && !$auth.loading) {
			if ($auth.user) {
				goto('/dashboard');
			} else {
				goto('/login');
			}
		}
	});
</script>

<div class="min-h-screen flex items-center justify-center bg-gray-50">
	<div class="animate-pulse text-gray-500">Loading...</div>
</div>
