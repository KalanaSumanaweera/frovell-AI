'use client';

export const themeScript = `
  (function () {
    const saved = localStorage.getItem('frovell-theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = saved || (prefersDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);
  })();
`;

export function toggleTheme(): string {
    if (typeof window === 'undefined') return 'dark';
    const current = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('frovell-theme', next);
    document.dispatchEvent(new CustomEvent('themechange', { detail: { theme: next } }));
    return next;
}

export function getTheme(): string {
    if (typeof window === 'undefined') return 'dark';
    return document.documentElement.getAttribute('data-theme') || 'dark';
}
