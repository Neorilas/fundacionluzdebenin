import { describe, it, expect } from 'vitest';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { corregir, FRASES } = require('../../scripts/quitar-apadrinamientos.cjs');

type Frase = [string, string, string, string];
const frases = FRASES as Frase[];
const slugs = [...new Set(frases.map(f => f[0]))];

// Artículo con todos los textos antiguos que el script espera encontrar.
const articulo = (slug: string) => {
  const post: Record<string, string> = { slug, contentEs: '', contentFr: '', tags: '' };
  for (const [s, campo, antes] of frases) if (s === slug) post[campo] += `[${antes}]`;
  return post;
};

describe('quitar apadrinamientos', () => {
  it.each(slugs)('%s: no quedan menciones ni enlaces a campañas', slug => {
    const { data, avisos } = corregir(articulo(slug));
    expect(avisos).toEqual([]);
    expect(Object.values(data).join(' ')).not.toMatch(/apadrin|parrain|campanas/i);
  });

  it.each(slugs)('%s: repetirlo no cambia nada', slug => {
    const post = articulo(slug);
    const otra = corregir({ ...post, ...corregir(post).data });
    expect(otra).toEqual({ data: {}, avisos: [] });
  });

  it('avisa si el texto se ha editado y no lo toca', () => {
    const { data, avisos } = corregir({ slug: slugs[0], contentEs: 'otro', contentFr: 'autre', tags: '[]' });
    expect(data).toEqual({});
    expect(avisos.length).toBeGreaterThan(0);
  });

  it('cada idioma enlaza a su página de donar', () => {
    for (const [, campo, , despues] of frases) {
      const otro = campo === 'contentFr' ? '/es/' : '/fr/';
      expect(despues).not.toContain(otro);
    }
  });
});
