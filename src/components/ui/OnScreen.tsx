import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Keeps a heavy picture as it was while it is scrolled out of view, so the visible parts stay smooth. */
export function OnScreen({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(true);
  const shown = useRef(children);
  if (seen) shown.current = children;
  useEffect(() => {
    if (!box.current) return;
    const o = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { rootMargin: '120px' });
    o.observe(box.current);
    return () => o.disconnect();
  }, []);
  return <div ref={box}>{shown.current}</div>;
}
