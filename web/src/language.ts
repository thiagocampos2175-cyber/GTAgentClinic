/** This page is in Spanish only. First import: the client's interface reads the choice as it loads (client/src/i18n). */
try {
  localStorage.setItem('ac.lang', 'es');
} catch {
  // private browsing: Spanish is the default too
}
const url = new URL(location.href);
if (url.searchParams.has('lang')) {
  url.searchParams.delete('lang');
  history.replaceState(null, '', url);
}
export {};
