import { Lang } from './types';

/**
 * Project stats are stored as { label: value } with a single Spanish label, so
 * the French page needs its own names. Unknown labels are shown as they are.
 */
const FR_LABELS: Record<string, string> = {
  'orfanatos': 'orphelinats',
  'niños': 'enfants',
  'personal actual': 'personnel actuel',
  'coste por persona': 'coût par personne',
  'ratio actual': 'ratio actuel',
  'gallinas': 'poules',
  'huevos al año': 'œufs par an',
  'viviendas': 'logements',
  'ovejas para empezar': 'brebis au départ',
  'carneros': 'béliers',
  'objetivo a 3 años': 'objectif à 3 ans',
};

const FR_VALUES: Array<[RegExp, string]> = [
  [/€\/mes\b/g, '€/mois'],
  [/\bniños\/adulto\b/g, 'enfants/adulte'],
  [/\bcabezas\b/g, 'têtes'],
];

export function localizeProjectStat(label: string, value: string | number, lang: Lang): { label: string; value: string } {
  if (lang !== 'fr') return { label, value: String(value) };
  return {
    label: FR_LABELS[label.toLowerCase()] ?? label,
    value: FR_VALUES.reduce((v, [re, fr]) => v.replace(re, fr), String(value)),
  };
}
