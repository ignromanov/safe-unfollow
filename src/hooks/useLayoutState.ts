import { useEffect } from 'react';

/**
 * Start each route at the top, or at the heading its fragment names. The effect runs after the
 * browser has already jumped to that heading, so a bare scroll to the top undid every deep link.
 * A fragment that names nothing (Auto ads add #google_vignette) still means the top.
 *
 * Also carried a `mounted` flag until Layout's no-data gate moved to useHasResults. Nothing
 * read it after that, but the useState/useEffect pair still forced a second commit of the
 * whole page shell on every load — the exact post-hydration cost this branch exists to remove.
 */
export function useLayoutState(pathname: string): void {
  useEffect(() => {
    const section = document.getElementById(window.location.hash.slice(1));
    if (section) section.scrollIntoView();
    else window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
}
