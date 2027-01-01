/** content/library.ts for the browser: the same case records, bundled instead of read from disk. */
import type { LibraryCase } from '../../shared/caseLibrary';

const files = import.meta.glob<LibraryCase>('../../content/library/*.json', { eager: true, import: 'default' });
const cases = Object.values(files).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

export const loadLibrary = (): LibraryCase[] => cases;
