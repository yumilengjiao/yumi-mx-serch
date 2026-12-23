// Firefox's native browser namespace provides Promise-based APIs consistently.
declare const browser: typeof chrome | undefined;
export const extension = typeof browser === 'undefined' ? chrome : browser;
export const isFirefox = 'getBrowserInfo' in extension.runtime;
