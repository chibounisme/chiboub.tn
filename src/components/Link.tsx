import type { ComponentPropsWithoutRef } from 'react';

export default function Link({
  href,
  target,
  rel,
  ...props
}: ComponentPropsWithoutRef<'a'>) {
  const external = /^(https?:)?\/\//i.test(href ?? '');
  const linkTarget = target ?? (external ? '_blank' : undefined);
  const opensNewTab = linkTarget?.toLowerCase() === '_blank';
  if (opensNewTab) {
    const tokens = rel?.split(/\s+/).filter(Boolean) ?? [];
    rel = [...new Set([...tokens, 'noopener', 'noreferrer'])].join(' ');
  }

  return (
    <a
      href={href}
      target={linkTarget}
      rel={rel}
      aria-description={opensNewTab ? 'Opens in a new tab' : undefined}
      {...props}
    />
  );
}
