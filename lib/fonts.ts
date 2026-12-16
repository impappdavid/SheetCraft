/** Google fonts that suit the blueprint look. Loaded once; needs internet the first time, then the browser caches them. */
export const GOOGLE_FONTS = ['Architects Daughter', 'Patrick Hand', 'Caveat', 'Kalam', 'Shadows Into Light', 'Reenie Beanie', 'Share Tech Mono', 'Special Elite', 'Courier Prime'];

export async function loadGoogleFonts(): Promise<void> {
  if (typeof document === 'undefined') return;
  if (!document.getElementById('bp-google-fonts')) {
    const link = document.createElement('link');
    link.id = 'bp-google-fonts'; link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?${GOOGLE_FONTS.map((f) => `family=${f.replace(/ /g, '+')}`).join('&')}&display=swap`;
    document.head.appendChild(link);
    await new Promise<void>((res) => { link.onload = () => res(); link.onerror = () => res(); setTimeout(res, 4000); });
  }
  await Promise.all(GOOGLE_FONTS.map((f) => document.fonts.load(`16px "${f}"`).catch(() => undefined)));
}
