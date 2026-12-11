// Importes en dólares para el sitio: «USD 20», «USD 1,40» (es) / «USD 1.40» (en).
// Lo usan la página de precios en el build y su calculadora en el navegador, así
// los dos muestran el mismo texto para el mismo número.
import type { Lang } from '../i18n/ui';

const LOCALES: Record<Lang, string> = { es: 'es-AR', en: 'en-US' };

export function formatUsd(amount: number, lang: Lang): string {
  const n = Number.isFinite(amount) ? amount : 0;
  return `USD ${n.toLocaleString(LOCALES[lang], { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}
