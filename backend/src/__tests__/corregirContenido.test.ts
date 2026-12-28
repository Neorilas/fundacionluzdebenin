import { describe, it, expect } from 'vitest';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { corregirErratas, cambiar, diferencias, mismosDatos, FRASES } = require('../../scripts/corregir-contenido-2026-12.cjs');

describe('corregirErratas', () => {
  it('corrige palabras completas', () => {
    expect(corregirErratas('La granja avicola de Benin')).toBe('La granja avícola de Benín');
    expect(corregirErratas('Beninés')).toBe('Beninés');
  });

  it('no toca etiquetas, enlaces, URLs ni correos', () => {
    const html = '<a href="/es/proyectos/granja-avicola/">granja avicola</a>';
    expect(corregirErratas(html)).toBe('<a href="/es/proyectos/granja-avicola/">granja avícola</a>');
    expect(corregirErratas('[avicola](/es/avicola/)')).toBe('[avícola](/es/avicola/)');
    expect(corregirErratas('https://x.org/avicola info@avicola.org')).toBe('https://x.org/avicola info@avicola.org');
  });

  it('no toca rutas relativas ni palabras correctas parecidas', () => {
    expect(corregirErratas('/uploads/Benin-1.webp')).toBe('/uploads/Benin-1.webp');
    expect(corregirErratas('{"img":"/uploads/envio.jpg"}')).toBe('{"img":"/uploads/envio.jpg"}');
    expect(corregirErratas('puede provenir de aquí, y como puedes ver')).toBe('puede provenir de aquí, y como puedes ver');
  });

  it('es idempotente', () => {
    const una = corregirErratas('un granja avicola que llevamos acabo en Benin');
    expect(una).toBe('una granja avícola que llevamos a cabo en Benín');
    expect(corregirErratas(una)).toBe(una);
  });
});

describe('cambiar', () => {
  it('distingue cambio, ya hecho y texto editado por otra persona', () => {
    expect(cambiar('a viejo b', 'viejo', 'nuevo')).toEqual({ texto: 'a nuevo b', estado: 'cambia' });
    expect(cambiar('a nuevo b', 'viejo', 'nuevo').estado).toBe('ya estaba');
    expect(cambiar('otra cosa', 'viejo', 'nuevo')).toEqual({ texto: 'otra cosa', estado: 'NO ENCONTRADO' });
  });

  it('ninguna frase nueva contiene la antigua (repetir el script no duplica texto)', () => {
    for (const [, clave, , antes, despues] of FRASES) {
      expect(despues.includes(antes), `${clave}: ${antes}`).toBe(false);
    }
  });
});

describe('simulacro', () => {
  it('enseña cada tramo que cambia', () => {
    expect(diferencias('la granja avicola de Benin crece cada año', 'la granja avícola de Benín crece cada año')).toEqual(['«avicola» → «avícola»', '«Benin» → «Benín»']);
    expect(diferencias('igual', 'igual')).toEqual([]);
  });

  it('compara los datos de proyecto sin mirar el orden', () => {
    expect(mismosDatos({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
    expect(mismosDatos({ a: 1 }, { a: 2 })).toBe(false);
  });
});
