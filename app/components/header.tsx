'use client';

import { Github } from 'lucide-react';
import { ThemeSwitcher } from './theme-switcher';

const GITHUB_URL = 'https://github.com/Haris-Ahmed07';

function LogoMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="text-brand-text">
      <path d="M2 16 7.5 10.5 11 13.5 16 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16" cy="6" r="2" fill="currentColor" />
    </svg>
  );
}

export function Header() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-2">
          <LogoMark />
          <span className="text-[15px] font-semibold tracking-[-0.02em]">Launch Path</span>
        </div>
        <div className="flex items-center gap-1">
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub profile"
            className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-200 hover:bg-accent hover:text-foreground"
          >
            <Github className="h-[18px] w-[18px]" aria-hidden="true" />
          </a>
          <ThemeSwitcher />
        </div>
      </div>
    </header>
  );
}
