/**
 * Quita del blog las menciones a apadrinar una gallina o una oveja: las campanas
 * ya no existen (dic. 2026) y sus enlaces daban error. Se cambian por donaciones.
 *
 *   node scripts/quitar-apadrinamientos.cjs            simulacro: solo lista los cambios
 *   node scripts/quitar-apadrinamientos.cjs --aplicar  guarda copia junto a la BD y escribe
 *
 * De un solo uso, NO va en el arranque. Solo cambia el texto antiguo exacto;
 * si falta alguno, avisa y no escribe nada. Repetirlo no hace nada.
 */
const fs = require('fs');
const path = require('path');
const { cambiar, diferencias } = require('./corregir-contenido-2026-12.cjs');

const WEB = 'https://fundacionluzdebenin.org';
const enlace = (lang, texto) => `<a href="${WEB}/${lang}/colabora/">${texto}</a>`;
const HUEVOS = '300000-huevos-como-nuestra-granja-alimenta-cuatro-orfanatos';
const FORMAS = '5-formas-de-ayudar-a-los-orfanatos-de-africa';
const ESTRENO = 'estrenamos-pagina-web';

// [slug, campo, antes, despues]
const FRASES = [
  [HUEVOS, 'contentEs', 'apadrinando una gallina desde tan solo 5€ al mes.',
    'haciendo una donación puntual o mensual: 10€ cubren el cuidado integral de una gallina durante un mes.'],
  [HUEVOS, 'contentEs', `<p><a href="${WEB}/es/campanas/apadrina-gallina">Apadrina una gallina -&gt;</a></p>\n<p>O puedes donar cualquier otra cantidad que prefieras</p>`,
    '<p>Puedes donar la cantidad que prefieras</p>'],
  [HUEVOS, 'contentFr', 'en parrainant une poule à partir de seulement 5\u00a0€ par mois.',
    "par un don ponctuel ou mensuel\u00a0: avec 10\u00a0€, vous couvrez les soins complets d'une poule pendant un mois."],
  [HUEVOS, 'contentFr', `<p><a href="${WEB}/es/campanas/apadrina-gallina">Parrainez une poule -&gt;</a></p>\n<p>Ou vous pouvez donner n&#39;importe quel autre montant que vous préférez</p>\n<p><a href="${WEB}/es/colabora">Donner -&gt;</a></p>`,
    `<p>Vous pouvez donner le montant que vous préférez</p>\n<p>${enlace('fr', 'Donner -&gt;')}</p>`],
  [HUEVOS, 'tags', ',"apadrina una gallina"', ''],

  [ESTRENO, 'contentEs', `puedes apadrinar una de las ovejas y ponerle nombre! <a href="${WEB}/es/campanas/apadrina-oveja">¡Apadrina una oveja ahora!</a>`,
    `${enlace('es', 'puedes hacer una donación')}.`],
  [ESTRENO, 'contentFr', `vous pouvez parrainer l&#39;un des moutons et lui donner un nom\u00a0! <a href="${WEB}/es/campanas/apadrina-oveja">Parrainez un mouton maintenant\u00a0!</a>`,
    `${enlace('fr', 'vous pouvez faire un don')}.`],

  // En espanol estos dos puntos ya se cambiaron a mano; el frances se quedo atras.
  [FORMAS, 'contentFr', "Parrainant une poule de notre ferme. Nous avons la ferme là-bas qui fonctionne, mais si vous voulez aussi en faire partie, vous pouvez le faire. Il vous suffit de parrainer l'une de nos poules et nous nous occupons du reste. C'est l'une de nos initiatives les plus amusantes et les plus aimables qui aide également à comprendre les plus petits comment vous pouvez aider d'autres personnes dans le besoin avec des actions concrètes. Si vous voulez en savoir plus, vous pouvez entrer ici, en plus, vous pouvez lui donner le nom → Parrainer une poule au Bénin",
    `Aider à l'entretien de notre ferme. Notre ferme fonctionne déjà là-bas, mais si vous voulez vous aussi en faire partie, c'est possible\u00a0: il vous suffit d'apporter votre contribution depuis la page des dons. C'est l'une de nos initiatives les plus enthousiasmantes. Pour y participer → ${enlace('fr', 'Faire un don')}`],
  [FORMAS, 'contentFr', "Parrainage d'un mouton de notre troupeau.", "Nous aider à acheter et à entretenir une brebis du troupeau."],
  [FORMAS, 'contentFr', 'Si vous souhaitez parrainer votre mouton au Bénin, vous pouvez le faire ici → Parrainez un mouton au Bénin',
    `Si vous souhaitez soutenir cette initiative, c'est par ici → ${enlace('fr', 'Faire un don pour le troupeau')}`],
];

/** Aplica las frases de un articulo. Devuelve los campos que cambian y los avisos. */
function corregir(post) {
  const data = {}, avisos = [];
  for (const [slug, campo, antes, despues] of FRASES) {
    if (slug !== post.slug) continue;
    const actual = data[campo] ?? post[campo];
    const res = cambiar(actual, antes, despues);
    if (res.estado === 'cambia') data[campo] = res.texto;
    // `despues` vacio (la etiqueta): que falte es que ya esta hecho.
    else if (res.estado === 'NO ENCONTRADO' && despues !== '') avisos.push(`${slug} ${campo}: no aparece «${antes.slice(0, 70)}…»`);
  }
  return { data, avisos };
}

async function main() {
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();
  const aplicar = process.argv.includes('--aplicar');
  try {
    const slugs = [...new Set(FRASES.map((f) => f[0]))];
    const posts = await prisma.blogPost.findMany({ where: { slug: { in: slugs } } });
    const avisos = slugs.filter((s) => !posts.some((p) => p.slug === s)).map((s) => `${s}: no existe`);
    const copia = [], cambios = [];
    for (const p of posts) {
      const r = corregir(p);
      avisos.push(...r.avisos);
      const campos = Object.keys(r.data);
      if (!campos.length) continue;
      console.log(`\n${p.slug}`);
      for (const c of campos) for (const d of diferencias(p[c], r.data[c])) console.log(`  ${c}: ${d}`);
      copia.push({ modelo: 'post', id: p.id, antes: Object.fromEntries(campos.map((c) => [c, p[c]])) });
      cambios.push(prisma.blogPost.update({ where: { id: p.id }, data: r.data }));
    }
    if (avisos.length) console.log(`\nAvisos:\n- ${avisos.join('\n- ')}`);
    if (aplicar && avisos.length) throw new Error('Hay avisos: no se ha escrito nada');
    if (aplicar && cambios.length) {
      const bd = (process.env.DATABASE_URL || '').replace(/^file:/, '');
      if (!path.isAbsolute(bd)) throw new Error('DATABASE_URL debe ser una ruta absoluta para guardar la copia');
      const fichero = path.join(path.dirname(bd), `antes-de-quitar-apadrinamientos-${Date.now()}.json`);
      fs.writeFileSync(fichero, JSON.stringify(copia, null, 2));
      console.log(`\nCopia de los textos anteriores: ${fichero}`);
      await prisma.$transaction(cambios);
    }
    console.log(`\n${cambios.length} artículo(s) ${aplicar ? 'corregidos' : 'por corregir (simulacro, no se ha escrito nada)'}.`);
  } finally {
    await prisma.$disconnect();
  }
}

module.exports = { corregir, FRASES };

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
