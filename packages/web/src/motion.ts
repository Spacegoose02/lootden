/** Whether the system asks for less motion (Windows "Animation effects" off, iOS/Android "Reduce motion"). */
export const reducedMotion = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Smooth scrolling, unless the system asks for less motion. CSS can't override a script's own "smooth". */
export const scrollBehavior = (): ScrollBehavior => (reducedMotion() ? "auto" : "smooth");
