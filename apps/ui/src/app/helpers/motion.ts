export const ANIMATION_MS = 320;
export const ANIMATION_EASING = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
