import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

export function initials(name: string): string {
	return name
		.trim()
		.split(/\s+/)
		.slice(0, 2)
		.map((p) => p[0])
		.join('')
		.toUpperCase();
}

export function referenceCode(): string {
	// 8 base36 chars from a CSPRNG (~2.8e12 codes); booking creation also
	// retries on the unique constraint, so a collision never loses a booking.
	const bytes = crypto.getRandomValues(new Uint8Array(8));
	const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
	const part = [...bytes].map((b) => alphabet[b % 36]).join('');
	return `MWD-${part}`;
}

export function slugify(input: string): string {
	return input
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 48);
}
