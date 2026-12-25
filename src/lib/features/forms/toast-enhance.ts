/** Single copy of the form enhance handler (was duplicated in 4 pages). */
import type { SubmitFunction } from '$app/forms';
import { toast } from 'svelte-sonner';

/**
 * Double-submit protection (2026-12-25 audit): while a form is in flight
 * its submit buttons are disabled and a second submit is cancelled, so a
 * double-tap cannot fire the action twice. The server-side idempotency
 * key (hidden `idempotencyKey` field) covers the lost-response retry:
 * resubmitting the unchanged form replays; editing any field rotates the
 * key because that is a new intent.
 */
export function toastEnhance(confirmMsg?: string): SubmitFunction {
	return ({ formElement, cancel }) => {
		if (formElement.dataset.submitting === '1') {
			cancel();
			return;
		}
		if (confirmMsg && !confirm(confirmMsg)) {
			cancel();
			return;
		}
		if (!formElement.dataset.keyRotation) {
			formElement.dataset.keyRotation = '1';
			formElement.addEventListener('input', () => {
				const key = formElement.querySelector<HTMLInputElement>('input[name="idempotencyKey"]');
				if (key) key.value = crypto.randomUUID();
			});
		}
		formElement.dataset.submitting = '1';
		formElement.setAttribute('aria-busy', 'true');
		const buttons = formElement.querySelectorAll<HTMLButtonElement>(
			'button[type="submit"], button:not([type])'
		);
		buttons.forEach((b) => (b.disabled = true));
		const release = () => {
			delete formElement.dataset.submitting;
			formElement.removeAttribute('aria-busy');
			buttons.forEach((b) => (b.disabled = false));
		};
		return async ({ result, update }) => {
			try {
				if (result.type === 'success') {
					const d = result.data as { message?: string } | undefined;
					if (d?.message) toast.success(d.message);
					await update();
				} else if (result.type === 'failure') {
					const d = result.data as { error?: string } | undefined;
					toast.error(d?.error ?? 'حدث خطأ، حاول مرة أخرى');
					await update({ reset: false });
				} else if (result.type === 'error') {
					toast.error('تعذّر الاتصال، حاول مرة أخرى — لن يتكرر الطلب');
				} else {
					await update();
				}
			} finally {
				release();
			}
		};
	};
}
