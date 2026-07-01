'use client';

import { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';
import { toggleTheme, getTheme } from '@/lib/theme';

export default function ThemeToggle() {
    const [theme, setTheme] = useState<string>('dark');
    const [mounted, setMounted] = useState<boolean>(false);

    useEffect(() => {
        setMounted(true);
        setTheme(getTheme());

        const handleThemeChange = (e: Event) => {
            const customEvent = e as CustomEvent<{ theme: string }>;
            setTheme(customEvent.detail.theme);
        };

        document.addEventListener('themechange', handleThemeChange);
        return () => {
            document.removeEventListener('themechange', handleThemeChange);
        };
    }, []);

    const handleToggle = () => {
        const next = toggleTheme();
        setTheme(next);
    };

    if (!mounted) {
        return (
            <button
                aria-label="Theme toggle placeholder"
                className="w-10 h-10 rounded-full bg-glass-d border border-border-custom flex items-center justify-center pointer-events-none opacity-50"
            >
                <div className="w-4 h-4 rounded-full bg-current" />
            </button>
        );
    }

    return (
        <button
            onClick={handleToggle}
            aria-label="Toggle light/dark theme"
            className="w-10 h-10 rounded-full flex items-center justify-center border border-border-custom bg-[var(--glass)] hover:bg-[var(--glass-b)] hover:border-accent hover:text-white transition duration-300 shadow-md text-text-secondary focus:outline-none"
        >
            {theme === 'dark' ? (
                <Sun size={16} className="text-white hover:text-accent transition duration-300" />
            ) : (
                <Moon size={16} className="text-mid hover:text-accent transition duration-300" />
            )}
        </button>
    );
}
