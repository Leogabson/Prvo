'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { Button } from './ui/button';

export function Navbar() {
  const { user, usage, logout } = useAuth();
  const pathname = usePathname();

  const navItems = [
    { href: '/dashboard', label: 'Dashboard' },
    { href: '/ideas/new', label: 'New Idea' },
    { href: '/settings', label: 'Settings' },
  ];

  const isActive = (href: string) =>
    pathname === href || (href !== '/dashboard' && pathname?.startsWith(href));

  return (
    <header className="border-b border-stone-border bg-paper sticky top-0 z-40">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 text-ink font-serif text-lg font-bold tracking-tight"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-vermilion inline-block" />
            Prvo
          </Link>
          {user && (
            <nav className="hidden sm:flex items-center gap-5 text-sm font-medium">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`transition-colors ${
                    isActive(item.href)
                      ? 'text-ink font-semibold'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          )}
        </div>

        {user ? (
          <div className="flex items-center gap-3 sm:gap-4 text-sm">
            {usage && (
              <span className="text-xs font-mono text-ink-muted hidden md:inline-block">
                {usage.activeIdeas} of {usage.limit} ideas used
              </span>
            )}
            <Link
              href="/settings"
              className="hover:text-ink text-ink-muted transition-colors text-xs sm:text-sm truncate max-w-[120px] sm:max-w-none"
            >
              {user.name || user.email}
            </Link>
            <Button
              variant="outline"
              size="sm"
              onClick={() => logout()}
              className="text-xs h-8"
            >
              Log out
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Log in
              </Button>
            </Link>
            <Link href="/signup">
              <Button variant="primary" size="sm">
                Sign up
              </Button>
            </Link>
          </div>
        )}
      </div>

      {/* Mobile Navigation Strip — always accessible on small viewports */}
      {user && (
        <nav
          aria-label="Mobile navigation"
          className="sm:hidden border-t border-stone-border/70 bg-stone/15 px-4 flex items-center justify-between text-xs font-medium"
        >
          <div className="flex items-center gap-5">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`py-2.5 border-b-2 transition-colors ${
                  isActive(item.href)
                    ? 'border-vermilion text-ink font-semibold'
                    : 'border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
          {usage && (
            <span className="font-mono text-[11px] text-ink-muted">
              {usage.activeIdeas}/{usage.limit}
            </span>
          )}
        </nav>
      )}
    </header>
  );
}
