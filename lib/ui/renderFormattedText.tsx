import React from 'react';

/**
 * A lightweight, safe Markdown and formatting parser for chat bubbles.
 * Parses:
 * - **bold** or __bold__ to <strong>
 * - *italic* or _italic_ to <em>
 * - `code` to <code>
 * - Lines starting with '*', '-', '+', or '1.' as bullet/numbered items
 * - Newlines to paragraph/line blocks
 */
export function renderFormattedText(text: string): React.ReactNode {
    if (!text) return null;

    const lines = text.split('\n');

    return lines.map((line, lineIdx) => {
        let isBullet = false;
        let cleanLine = line;

        // Match bullet pattern: optional spaces, then *, -, +, or numbered list, then space
        const bulletMatch = line.match(/^(\s*)([*+-]|\d+\.)\s+(.*)$/);
        if (bulletMatch) {
            isBullet = true;
            cleanLine = bulletMatch[3];
        }

        const parts: React.ReactNode[] = [];
        let currentIndex = 0;

        // Combined regex for:
        // 1. (** or __) content
        // 2. (* or _) content
        // 3. (`) content
        const regex = /(\*\*|__)(.*?)\1|(\*|_)(.*?)\3|(`)(.*?)\5/g;
        let match;

        while ((match = regex.exec(cleanLine)) !== null) {
            const matchIndex = match.index;

            // Normal text before match
            if (matchIndex > currentIndex) {
                parts.push(cleanLine.substring(currentIndex, matchIndex));
            }

            if (match[1]) {
                // Bold text
                parts.push(
                    <strong key={matchIndex} className="font-bold">
                        {match[2]}
                    </strong>
                );
            } else if (match[3]) {
                // Italic text
                parts.push(<em key={matchIndex} className="italic">{match[4]}</em>);
            } else if (match[5]) {
                // Code block style
                parts.push(
                    <code key={matchIndex} className="font-mono bg-[var(--bg)] px-1 rounded text-[10px] border border-[var(--border)]">
                        {match[6]}
                    </code>
                );
            }

            currentIndex = regex.lastIndex;
        }

        if (currentIndex < cleanLine.length) {
            parts.push(cleanLine.substring(currentIndex));
        }

        if (isBullet) {
            return (
                <div key={lineIdx} className="flex items-start gap-2 ml-2 my-1">
                    <span className="text-[var(--accent)] select-none mt-1 text-[10px] font-bold">•</span>
                    <span className="flex-1 whitespace-pre-wrap">{parts}</span>
                </div>
            );
        }

        return (
            <div key={lineIdx} className={cleanLine.trim() === '' ? 'h-2' : 'min-h-[1.2rem] whitespace-pre-wrap'}>
                {parts}
            </div>
        );
    });
}
