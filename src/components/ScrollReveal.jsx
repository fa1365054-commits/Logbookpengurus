import { useEffect, useRef, useState } from 'react';

const offsets = {
  up: 'translateY(1.5rem)',
  down: 'translateY(-1.5rem)',
  left: 'translateX(1.5rem)',
  right: 'translateX(-1.5rem)',
  fade: 'none',
};

export default function ScrollReveal({
  children,
  direction = 'up',
  delay = 0,
  duration = 500,
  once = true,
  className = '',
}) {
  const elementRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => (
    typeof window !== 'undefined'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ));

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = (event) => setReducedMotion(event.matches);
    setReducedMotion(mediaQuery.matches);
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', updatePreference);
      return () => mediaQuery.removeEventListener('change', updatePreference);
    }
    mediaQuery.addListener(updatePreference);
    return () => mediaQuery.removeListener(updatePreference);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setVisible(true);
      return undefined;
    }
    const element = elementRef.current;
    if (!element || !('IntersectionObserver' in window)) {
      setVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (once) {
        if (!entry.isIntersecting) return;
        setVisible(true);
        observer.unobserve(entry.target);
        return;
      }
      setVisible(entry.isIntersecting);
    }, { threshold: 0.12 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [once, reducedMotion]);

  const safeDirection = offsets[direction] ? direction : 'up';
  return (
    <div
      ref={elementRef}
      className={className}
      style={{
        opacity: reducedMotion || visible ? 1 : 0,
        transform: reducedMotion || visible || safeDirection === 'fade' ? 'none' : offsets[safeDirection],
        transition: reducedMotion ? 'none' : `opacity ${duration}ms cubic-bezier(0.22, 1, 0.36, 1), transform ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        transitionDelay: reducedMotion ? '0ms' : `${Math.max(0, delay)}ms`,
        willChange: reducedMotion || visible ? 'auto' : 'opacity, transform',
      }}
    >
      {children}
    </div>
  );
}
