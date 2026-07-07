const RESERVED_WORDS = new Set([
    'api', 'chat', 'dashboard', 'superadmin', 'login', 'logout', 'register', 'signup',
    'admin', 'settings', 'billing', 'support', 'help', 'about', 'contact', 'home', 'index',
    'frovell', 'www', 'mail', 'smtp', 'static', 'assets', 'public', 'private', 'internal',
    'health', 'status', 'verify', 'confirm', 'reset', 'invite', 'accept', 'decline',
    'webhook', 'callback', 'oauth', 'auth', 'token', 'session', 'user', 'users', 'tenant',
    'tenants', 'plan', 'plans', 'pricing', 'terms', 'privacy', 'legal', 'null', 'undefined'
]);

/**
 * Validates a tenant slug based on Phase 2 rules.
 */
export function validateSlug(slug: string): { valid: boolean; error?: string } {
    if (!slug) {
        return { valid: false, error: 'Slug is required.' };
    }

    const lowerSlug = slug.toLowerCase().trim();

    // Length check
    if (lowerSlug.length < 3) {
        return { valid: false, error: 'Slug must be at least 3 characters long.' };
    }
    if (lowerSlug.length > 40) {
        return { valid: false, error: 'Slug cannot exceed 40 characters.' };
    }

    // Format: lowercase letters, numbers, hyphens only
    const formatRegex = /^[a-z0-9-]+$/;
    if (!formatRegex.test(lowerSlug)) {
        return { valid: false, error: 'Slug can only contain lowercase letters, numbers, and hyphens.' };
    }

    // Consecutives, leading, or trailing check
    if (lowerSlug.startsWith('-')) {
        return { valid: false, error: 'Slug cannot start with a hyphen.' };
    }
    if (lowerSlug.endsWith('-')) {
        return { valid: false, error: 'Slug cannot end with a hyphen.' };
    }
    if (lowerSlug.includes('--')) {
        return { valid: false, error: 'Slug cannot contain consecutive hyphens.' };
    }

    // Reserved words check
    if (RESERVED_WORDS.has(lowerSlug)) {
        return { valid: false, error: `"${lowerSlug}" is a reserved word and cannot be used.` };
    }

    return { valid: true };
}

/**
 * Suggests a slug from a business name.
 */
export function suggestSlug(businessName: string): string {
    if (!businessName) return '';

    return businessName
        .toLowerCase()
        // Replace spaces and special characters with hyphens
        .replace(/[^a-z0-9]/g, '-')
        // Replace consecutive hyphens with a single hyphen
        .replace(/-+/g, '-')
        // Remove leading hyphens
        .replace(/^-+/, '')
        // Remove trailing hyphens
        .replace(/-+$/, '')
        // Trim length to max 40
        .substring(0, 40)
        // Remove trailing hyphen after truncation if any
        .replace(/-+$/, '');
}
