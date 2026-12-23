import { useMemo } from 'react';

import { useIsDark } from '@/theme';

/** Un documento, que es una página completa. Va aislado: sin `allow-scripts` no puede ejecutar nada. */
export function DocFrame({ html, title }: { slug: string; html: string; title: string }) {
  const isDark = useIsDark();
  const page = useMemo(() => {
    // Las tipografías ya las ha cargado la app: se le pasan sus reglas para no repetirlas en cada documento.
    const rules = (document.getElementById('expo-generated-fonts') as HTMLStyleElement | null)?.sheet?.cssRules ?? [];
    const fonts = Array.from(rules, (rule) => rule.cssText).join('');
    return html
      .replace('<html lang="es"', `<html lang="es" data-theme="${isDark ? 'dark' : 'light'}"`)
      .replace('<style>', () => `<style>${fonts}`);
  }, [html, isDark]);
  return (
    <iframe title={title} srcDoc={page} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation"
      // Los enlaces entre documentos pueden ir a un apartado.
      onLoad={(event) => {
        const id = decodeURIComponent(window.location.hash.slice(1));
        if (id) event.currentTarget.contentDocument?.getElementById(id)?.scrollIntoView();
      }}
      style={{ flex: 1, width: '100%', border: 0 }} />
  );
}
