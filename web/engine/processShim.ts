/** Shared server modules read process.env; in the browser it is empty. Imported before them. */
(globalThis as { process?: unknown }).process ??= { env: {}, platform: 'browser', cwd: () => '/' };
export {};
