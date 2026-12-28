/**
 * Corrige las incoherencias y erratas del contenido que vive en la BD
 * (proyectos, FAQ, textos de paginas y blog). Revision de diciembre de 2026.
 *
 *   node scripts/corregir-contenido-2026-12.cjs            simulacro: solo lista los cambios
 *   node scripts/corregir-contenido-2026-12.cjs --aplicar  guarda copia de lo que cambia junto a la BD y escribe
 *
 * Es de un solo uso y NO va en el arranque del contenedor: pisaria lo que se
 * edite despues desde el panel. Cada cambio exige encontrar el texto antiguo
 * exacto; si alguien lo ha editado ya, avisa y no lo toca. Repetirlo no hace nada.
 */

const fs = require('fs');
const path = require('path');

// ── Erratas en espanol: [mal, bien]. Solo palabras completas y fuera de etiquetas y URLs ──
const ERRATAS = [
  ['Benin', 'Benín'], ['Africa', 'África'], ['paises', 'países'],
  ['avicola', 'avícola'], ['Avicola', 'Avícola'], ['un granja', 'una granja'],
  ['llevamos acabo', 'llevamos a cabo'], ['llevabamos acabo', 'llevábamos a cabo'],
  ['increible', 'increíble'], ['autonomas', 'autónomas'], ['huerfanos', 'huérfanos'],
  ['periodica', 'periódica'], ['proximamente', 'próximamente'], ['economicamente', 'económicamente'],
  ['aportandoles', 'aportándoles'], ['Valiendonos', 'Valiéndonos'], ['porpia', 'propia'],
  ['por si mismas', 'por sí mismas'], ['inciamos', 'iniciamos'], ['iniciabamos', 'iniciábamos'],
  ['construrir', 'construir'], ['proyectabamos', 'proyectábamos'], ['trabajabamos', 'trabajábamos'],
  ['muchisima', 'muchísima'], ['muchisimas', 'muchísimas'], ['solidas', 'sólidas'],
  ['estás pequeñas', 'estas pequeñas'], ['Construccion', 'Construcción'], ['Adecuacion', 'Adecuación'],
  ['Ayudandonos', 'Ayudándonos'], ['ayudanos', 'ayúdanos'], ['actualmos', 'actuamos'],
  ['orgnaizando', 'organizando'], ['proteina', 'proteína'], ['inciciativas', 'iniciativas'],
  ['estreanndo', 'estrenando'], ['un provenir', 'un porvenir'], ['desafio', 'desafío'], ['dabamos', 'dábamos'],
  ['sumale', 'súmale'], ['protegiendolas', 'protegiéndolas'], ['su hijos', 'sus hijos'],
  ['aprendana', 'aprendan'], ['provervio', 'proverbio'], ['enseñale', 'enséñale'], ['elllas', 'ellas'],
  ['newletter', 'newsletter'], ['vío la luz', 'vio la luz'], ['traveasía', 'travesía'],
  ['problematica', 'problemática'], ['enrequecimiento', 'enriquecimiento'], ['Envio', 'Envío'],
  ['envio', 'envío'], ['contendor', 'contenedor'], ['de al Renta', 'de la Renta'],
  ['proyecto especifico', 'proyecto específico'], ['a parte de las evidentes', 'aparte de las evidentes'],
  ['país dónde', 'país donde'], ['residencia dónde', 'residencia donde'], ['taller dónde', 'taller donde'],
  ['formaciones dónde', 'formaciones donde'], ['zona, dónde', 'zona, donde'], ['llega dónde', 'llega donde'],
  ['Benín, dónde', 'Benín, donde'], ['Como ayudar orfanatos', 'Cómo ayudar a orfanatos'],
  ['explicamos como hacerlo', 'explicamos cómo hacerlo'], ['contamos como lo', 'contamos cómo lo'],
  ['y como puedes hacerlo tú', 'y cómo puedes hacerlo tú'],
];

const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const REGLAS = ERRATAS.map(([mal, bien]) => [new RegExp(`(?<![\\p{L}\\d])${escapar(mal)}(?![\\p{L}\\d])`, 'gu'), bien]);

/** Corrige erratas dejando intactas etiquetas HTML, enlaces, rutas (todo lo que lleve /) y correos. */
function corregirErratas(texto) {
  if (!texto) return texto;
  return texto
    .split(/(<[^>]*>|\]\([^)]*\)|[^\s"'<>()[\]]*\/[^\s"'<>()[\]]*|[^\s"'<>]+@[^\s"'<>]+)/)
    .map((trozo, i) => (i % 2 ? trozo : REGLAS.reduce((t, [re, bien]) => t.replace(re, bien), trozo)))
    .join('');
}

const ENTIDADES = { '&euro;': '€', '&rsquo;': '’', '&ecirc;': 'ê' };

// `antes` son los restos de proyectos de ejemplo que hay hoy; si ya no coinciden, no se tocan.
// Los datos nuevos son solo cifras que ya dice el texto de cada ficha.
const DATOS_PROYECTO = {
  'orfanatos-apoyo-integral': { antes: { orfanatos: 4, ninos: 80, goal: 15000, raised: 9200 }, stats: { orfanatos: 4, 'niños': '+60' } },
  'granja-yogou': { antes: { children: 300, teachers: 12, classrooms: 8 }, stats: { gallinas: '2.500', 'huevos al año': '300.000' } },
  'residencia-enfermeria': { antes: { families: 50, hectares: 120, income: '+40%' }, stats: { viviendas: 3 } },
  'rebaño-ovejas': { antes: { nuevas_gallinas: 1000, goal: 18000, raised: 2100 }, stats: { 'ovejas para empezar': 40, carneros: 4, 'objetivo a 3 años': '300 cabezas' }, status: 'active' },
  'centro-formacion-mujeres': { antes: { patients: 1200, staff: 5, villages: 8 }, stats: {}, status: 'active' },
};
const mismosDatos = (a, b) => {
  const plano = (o) => JSON.stringify(Object.entries(o).sort(([x], [y]) => (x < y ? -1 : 1)));
  return plano(a) === plano(b);
};

// Frases concretas: [modelo, clave, campo, antes, despues]
const FRASES = [
  // Proyectos
  ['project', 'orfanatos-apoyo-integral', 'descEs', 'Orfanato de Marie de Marie de la Médaille miraculeuse', 'Orfanato de Marie de la Médaille miraculeuse'],
  ['project', 'centro-formacion-mujeres', 'descEs', 'hacerlas autonomas y darlas un porvenir', 'hacerlas autónomas y darles un porvenir'],
  ['project', 'centro-formacion-mujeres', 'descEs', 'personal docente que las enseñe', 'personal docente que les enseñe'],
  ['project', 'centro-formacion-mujeres', 'descEs', 'y las dará un oficio', 'y les dará un oficio'],
  ['project', 'centro-formacion-mujeres', 'descEs', 'Para eso vamos a iniciar la construcción de un taller de costura, la compra', 'Para eso hemos iniciado la construcción de un taller de costura, la compra'],
  ['project', 'centro-formacion-mujeres', 'descFr', 'nous allons lancer la construction d un atelier de couture, l achat', "nous avons lancé la construction d'un atelier de couture, l'achat"],
  ['project', 'centro-formacion-mujeres', 'descFr', 'frais d entretien', "frais d'entretien"],
  ['project', 'centro-formacion-mujeres', 'descFr', 'aller de l avant', "aller de l'avant"],
  ['project', 'granja-yogou', 'descEs', 'el excedente de la venta de huevos es utilizado para mantener y refinanciar la propia granja', 'los huevos que sobran se venden: con ese dinero se mantiene la propia granja y, lo que queda, ayuda a financiar otros proyectos'],
  ['project', 'granja-yogou', 'descFr', 'l excédent de la vente des œufs est utilisé pour entretenir et refinancer la ferme elle-même', "les œufs excédentaires sont vendus : cet argent sert à entretenir la ferme elle-même et, ce qui reste, à financer d'autres projets"],
  ['project', 'granja-yogou', 'descFr', '250 000 œufs', '300 000 œufs'],
  ['project', 'orfanatos-apoyo-integral', 'descEs', 'el rebaño de ovejas que estamos creando', 'el rebaño de ovejas'],
  ['project', 'rebaño-ovejas', 'descEs', 'Empieza con ilusión este año la implantación de un rebaño de ovejas que proveerá productos lecheros (Leche, queso y otros derivados)', 'Nuestro rebaño de ovejas ya está en marcha. Proveerá carne y productos lácteos (leche, queso y otros derivados)'],
  ['project', 'rebaño-ovejas', 'descEs', 'El objetivo es empezar con 40 ovejas y 4 carneros reproductores y alcanzar en 3 años un rebaño de 300 cabezas .', 'El objetivo es alcanzar las 300 cabezas en 3 años a partir de 40 ovejas y 4 carneros reproductores.'],
  ['project', 'rebaño-ovejas', 'descFr', 'C est avec enthousiasme que démarre cette année la mise en place d un troupeau de brebis qui fournira des produits laitiers', 'Notre troupeau de brebis est déjà en marche. Il fournira de la viande et des produits laitiers'],
  ['project', 'rebaño-ovejas', 'descFr', 'financer d autres', "financer d'autres"],
  ['project', 'rebaño-ovejas', 'descFr', 'L objectif est de commencer avec 40 brebis et 4 béliers reproducteurs pour atteindre en 3 ans un troupeau de 300 têtes.', "L'objectif est d'atteindre 300 têtes en 3 ans à partir de 40 brebis et 4 béliers reproducteurs."],
  ['project', 'rebaño-ovejas', 'descFr', 'construction d une bergerie, d une terrasse de séchage et d un dortoir', "construction d'une bergerie, d'une terrasse de séchage et d'un dortoir"],
  ['project', 'rebaño-ovejas', 'descFr', 'recrutement d un berger', "recrutement d'un berger"],
  ['project', 'residencia-enfermeria', 'descEs', 'la creación de un tres viviendas', 'la creación de tres viviendas'],
  ['project', 'residencia-enfermeria', 'descFr', 'la création de logements équipés', 'la création de trois logements équipés'],
  ['project', 'residencia-enfermeria', 'descFr', 'un service d infirmerie', "un service d'infirmerie"],
  ['project', 'residencia-enfermeria', 'descFr', 'à l âge', "à l'âge"],
  ['project', 'familia-saint-gerard-maiella', 'descFr', 'à l&rsquo;orphelinat Saint Gérard Maiella, à', 'À l’orphelinat Saint Gérard Maiella, à'],

  // FAQ
  ['faq', '¿Qué hace exactamente la Fundación Luz de Benín?', 'answerEs', 'cuatro orfanatos en la región de Cotonou (Benín)', 'cuatro orfanatos en el sur de Benín (Porto-Novo, Sakété, Ketou y Affamey)'],
  ['faq', '¿Qué hace exactamente la Fundación Luz de Benín?', 'answerFr', 'quatre orphelinats dans la région de Cotonou (Bénin)', 'quatre orphelinats dans le sud du Bénin (Porto-Novo, Sakété, Ketou et Affamey)'],
  ['faq', '¿Qué hace exactamente la Fundación Luz de Benín?', 'answerEs', 'y el resto se vende para financiar otros proyectos—', 'y el resto se vende para mantener la granja y ayudar a financiar otros proyectos—'],
  ['faq', '¿Son deducibles las donaciones en la declaración de la renta?', 'answerEs', 'Si llevas más de dos años donando la misma cantidad o más, el porcentaje sube al 45%.', 'A partir del tercer año seguido donando a la misma entidad, sin bajar el importe de un año a otro, ese 40% sube al 45%.'],
  ['faq', '¿Son deducibles las donaciones en la declaración de la renta?', 'answerFr', 'Si vous donnez le même montant ou plus depuis plus de deux ans, le pourcentage passe à 45 %.', "À partir de la troisième année consécutive de dons à la même organisation, sans baisser le montant d'une année à l'autre, ces 40 % passent à 45 %."],
  ['faq', '¿Cuánto me desgrava donar 50 € al mes a una ONG?', 'answerEs', '(un 45 % si llevas más de 2 años donando a la misma entidad)', '(un 45 % a partir del tercer año seguido donando a la misma entidad sin bajar el importe)'],
  ['faq', '¿Cuánto me desgrava donar 50 € al mes a una ONG?', 'answerFr', '(45 % si vous donnez depuis plus de 2 ans à la même entité)', '(45 % à partir de la troisième année consécutive de dons à la même entité sans baisser le montant)'],

  // Paginas
  ['page', 'colabora/impact/500eur', 'valueEs', 'Con 500€ .....', 'Con 500€ pagamos seis meses de sueldo de una cuidadora en el orfanato'],
  ['page', 'colabora/impact/500eur', 'valueFr', 'Avec 500\u00a0€ .....', "Avec 500\u00a0€, nous payons six mois de salaire d'une éducatrice à l'orphelinat"],
  ['page', 'colabora/impact/10eur', 'valueEs', 'cubrimos la alimentación semanal de una gallina', 'cubrimos el cuidado integral de una gallina durante un mes'],
  ['page', 'colabora/impact/10eur', 'valueFr', "10\u00a0€ , nous couvrons l'alimentation hebdomadaire d'une poule", "10\u00a0€, nous couvrons les soins complets d'une poule pendant un mois"],
  ['page', 'colabora/impact/30eur', 'valueFr', '30\u00a0€ , nous', '30\u00a0€, nous'],
  ['page', 'colabora/impact/100eur', 'valueEs', 'durante más de un mes a una', 'durante un mes a una'],
  ['page', 'colabora/impact/100eur', 'valueFr', "100\u00a0€ , nous formons pendant plus d'un mois", '100\u00a0€, nous formons pendant un mois'],
  ['page', 'home/impact1/text', 'valueEs', 'Alimentación de una gallina durante una semana', 'Cuidado integral de una gallina durante un mes'],
  ['page', 'home/impact1/text', 'valueFr', "Alimentation d'une poule pendant une semaine", "Soins complets d'une poule pendant un mois"],
  ['page', 'home/hero/stat2Value', 'valueEs', '+100', '+60'],
  ['page', 'home/hero/stat2Value', 'valueFr', '+100', '+60'],
  ['page', 'home/stat2/value', 'valueEs', '+50', '+60'],
  ['page', 'home/stat2/value', 'valueFr', '+50', '+60'],
  ['page', 'home/stat2/label', 'valueFr', "d'enfants avec une meilleure", 'enfants avec une meilleure'],
  ['page', 'que-hacemos/development/text', 'valueEs', 'el huerto y proximamente el rebaño', 'el huerto y el rebaño de ovejas'],
  ['page', 'que-hacemos/development/text', 'valueFr', 'le potager et bientôt le troupeau', 'le potager et le troupeau de brebis'],
  ['page', 'quienes-somos/timeline/data', 'valueEs', '" Se inicia la construcción de Centro', '"Se inicia la construcción del Centro'],
  ['page', 'quienes-somos/timeline/data', 'valueEs', 'Construccion de Aprisco para cría semiintensiva  de ovejas.', 'Construcción del aprisco para la cría semiintensiva de ovejas'],
  // En frances el aprisco salia dos veces y faltaba el centro de formacion.
  ['page', 'quienes-somos/timeline/data', 'valueFr', 'La construction de la bergerie pour le troupeau de moutons commence', 'La construction du Centre de Formation pour femmes abandonnées et enceintes commence'],
  ['page', 'quienes-somos/timeline/data', 'valueFr', "Construction de bergerie pour l'élevage semi-intensif  de moutons.", "Construction de la bergerie pour l'élevage semi-intensif de moutons"],

  // Blog
  ['post', 'deducete-donacion-renta-guia-ong', 'contentEs', 'Si donas de forma recurrente ≥3 años', 'Resto, a partir del tercer año seguido donando a la misma entidad sin bajar el importe'],
  ['post', 'deducete-donacion-renta-guia-ong', 'contentFr', 'Si vous donnez de manière récurrente ≥3 ans', 'Reste, à partir de la troisième année consécutive de dons à la même entité sans baisser le montant'],
  ['post', 'dona-en-nombre-de-alguien-regalo-que-cambia-vidas', 'contentEs', '<td>50 €</td>', '<td>100 €</td>'],
  ['post', 'dona-en-nombre-de-alguien-regalo-que-cambia-vidas', 'contentFr', '<td>50 €</td>', '<td>100 €</td>'],
  ['post', 'benin-pais-africa-occidental', 'excerptEs', 'por qué la Fundación lleva más de una década trabajando allí', 'por qué la Fundación trabaja allí desde 2021'],
  ['post', 'benin-pais-africa-occidental', 'excerptFr', 'y travaille depuis plus de dix ans', 'y travaille depuis 2021'],
  ['post', 'benin-pais-africa-occidental', 'contentEs', 'Los cuatro orfanatos de la región de Cotonou con los que', 'Los cuatro orfanatos del sur de Benín con los que'],
  ['post', 'benin-pais-africa-occidental', 'contentFr', 'Les quatre orphelinats de la région de Cotonou avec lesquels', 'Les quatre orphelinats du sud du Bénin avec lesquels'],
  ['post', 'como-ayudar-orfanatos-africa', 'contentEs', 'todos los subproductos como la lana, etc para', 'todos los subproductos para'],
  ['post', 'como-ayudar-orfanatos-africa', 'contentFr', 'tous les sous-produits tels que la laine, etc. pour', 'tous les sous-produits pour'],
  // Negritas de Markdown que se quedaron a medias dentro del HTML.
  ['post', '300000-huevos-como-nuestra-granja-alimenta-cuatro-orfanatos', 'contentEs', 'iniciabamos** el proyecto', 'iniciábamos el proyecto'],
  ['post', '300000-huevos-como-nuestra-granja-alimenta-cuatro-orfanatos', 'contentEs', 'avicola** con su huerto', 'avícola con su huerto'],
  ['post', '300000-huevos-como-nuestra-granja-alimenta-cuatro-orfanatos', 'contentFr', 'lancions ** le projet', 'lancions le projet'],
  ['post', '300000-huevos-como-nuestra-granja-alimenta-cuatro-orfanatos', 'contentFr', 'ferme avicole** avec', 'ferme avicole avec'],
];

/** Aplica un cambio exacto. Devuelve el texto y si se hizo, ya estaba o no aparece. */
function cambiar(texto, antes, despues) {
  if (texto.includes(antes)) return { texto: texto.split(antes).join(despues), estado: 'cambia' };
  const hecho = despues === '' ? texto.trim() === '' : texto.includes(despues) || texto.includes(corregirErratas(despues));
  return { texto, estado: hecho ? 'ya estaba' : 'NO ENCONTRADO' };
}

/** Lista los tramos que cambian, palabra a palabra, para poder revisar el simulacro. */
function diferencias(antes, despues) {
  const a = antes.split(/(\s+)/), b = despues.split(/(\s+)/), out = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    // Siguiente punto en que vuelven a coincidir tres trozos seguidos.
    let fin = null;
    for (let n = 1; n < a.length + b.length && !fin; n++) {
      for (let x = 0; x <= n; x++) {
        const p = i + x, q = j + n - x;
        if (p > a.length || q > b.length) continue;
        if ((p === a.length && q === b.length) || (p + 2 < a.length && a[p] === b[q] && a[p + 1] === b[q + 1] && a[p + 2] === b[q + 2])) { fin = [p, q]; break; }
      }
    }
    const [p, q] = fin || [a.length, b.length];
    out.push(`«${a.slice(i, p).join('').trim()}» → «${b.slice(j, q).join('').trim()}»`);
    i = p; j = q;
  }
  return out;
}

async function main() {
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();
  const aplicar = process.argv.includes('--aplicar');
  const avisos = [];
  let filas = 0;

  const MODELOS = {
    project: { tabla: prisma.project, clave: (r) => r.slug, es: ['titleEs', 'descEs', 'metaDescEs'], fr: ['descFr'] },
    faq: { tabla: prisma.faq, clave: (r) => r.questionEs, es: ['questionEs', 'answerEs'], fr: [] },
    page: { tabla: prisma.pageSection, clave: (r) => `${r.page}/${r.section}/${r.key}`, es: ['valueEs'], fr: [] },
    post: { tabla: prisma.blogPost, clave: (r) => r.slug, es: ['titleEs', 'metaTitleEs', 'excerptEs', 'contentEs'], fr: [] },
  };

  try {
    const pendientes = [];
    const copia = [];
    for (const [modelo, def] of Object.entries(MODELOS)) {
      const registros = await def.tabla.findMany();
      const frases = FRASES.filter((f) => f[0] === modelo);
      for (const f of frases) {
        if (!registros.some((r) => def.clave(r) === f[1])) avisos.push(`${modelo} «${f[1]}» no existe`);
      }
      for (const r of registros) {
        const nuevo = { ...r };
        for (const [, clave, campo, antes, despues] of frases) {
          if (clave !== def.clave(r)) continue;
          const res = cambiar(nuevo[campo], antes, despues);
          nuevo[campo] = res.texto;
          if (res.estado === 'NO ENCONTRADO') avisos.push(`${modelo} «${clave}» ${campo}: no aparece «${antes}»`);
        }
        for (const campo of def.es) nuevo[campo] = corregirErratas(nuevo[campo]);
        if (modelo === 'project') {
          for (const campo of ['descEs', 'descFr']) {
            nuevo[campo] = nuevo[campo].replace(/&(euro|rsquo|ecirc);/g, (m) => ENTIDADES[m]);
          }
          const datos = DATOS_PROYECTO[r.slug];
          if (datos) {
            const actuales = JSON.parse(r.stats || '{}');
            if (mismosDatos(actuales, datos.antes)) {
              nuevo.stats = JSON.stringify(datos.stats);
              if (datos.status) nuevo.status = datos.status;
            } else if (!mismosDatos(actuales, datos.stats)) {
              avisos.push(`project «${r.slug}»: los datos ya no son los de ejemplo; no se tocan`);
            }
          }
        }
        const data = {};
        for (const campo of Object.keys(nuevo)) if (nuevo[campo] !== r[campo]) data[campo] = nuevo[campo];
        if (Object.keys(data).length) {
          filas++;
          copia.push({ modelo, id: r.id, antes: Object.fromEntries(Object.keys(data).map((c) => [c, r[c]])) });
          console.log(`\n${modelo} «${def.clave(r)}»`);
          for (const c of Object.keys(data)) for (const d of diferencias(r[c], data[c])) console.log(`  ${c}: ${d}`);
          pendientes.push(def.tabla.update({ where: { id: r.id }, data }));
        }
      }
    }
    if (aplicar && pendientes.length) {
      const bd = (process.env.DATABASE_URL || '').replace(/^file:/, '');
      if (!path.isAbsolute(bd)) throw new Error('DATABASE_URL debe ser una ruta absoluta para guardar la copia');
      const fichero = path.join(path.dirname(bd), `antes-de-corregir-contenido-${Date.now()}.json`);
      fs.writeFileSync(fichero, JSON.stringify(copia, null, 2));
      console.log(`\nCopia de los textos anteriores: ${fichero}`);
      await prisma.$transaction(pendientes);
    }
    console.log(`\n${filas} registro(s) ${aplicar ? 'corregidos' : 'por corregir (simulacro, no se ha escrito nada)'}.`);
    if (avisos.length) console.log(`Avisos:\n- ${avisos.join('\n- ')}`);
  } finally {
    await prisma.$disconnect();
  }
}

module.exports = { corregirErratas, cambiar, diferencias, mismosDatos, ERRATAS, FRASES };

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
