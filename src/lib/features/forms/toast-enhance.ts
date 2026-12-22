/** Single copy of the form enhance handler (was duplicated in 4 pages). */
import type { SubmitFunction } from '$app/forms';
import { toast } from 'svelte-sonner';

export function toastEnhance(confirmMsg?: string): SubmitFunction {
	return ({ cancel }) => {
		if (confirmMsg && !confirm(confirmMsg)) {
			cancel();
			return;
		}
		return async ({ result, update }) => {
			if (result.type === 'success') {
				const d = result.data as { message?: string } | undefined;
				if (d?.message) toast.success(d.message);
				await update();
			} else if (result.type === 'failure') {
				const d = result.data as { error?: string } | undefined;
				toast.error(d?.error ?? 'حدث خطأ، حاول مرة أخرى');
				await update({ reset: false });
			} else {
				await update();
			}
		};
	};
}
