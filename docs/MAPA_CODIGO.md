# Mapa del código — Fundación Luz de Benín

> **Léelo antes de buscar.** Sirve para saber *dónde* tocar sin leer todo el
> repo. **Actualízalo en el mismo commit** que cualquier cambio que mueva
> ficheros, añada rutas/modelos/páginas o tome una decisión que lo afecte
> (con el porqué, no solo el inventario). Última revisión: 2026-12-28.

---

## 1. Visión general

Tres piezas en un monorepo, desplegadas con Docker en un VPS Hetzner compartido:

```
navegador ──► Caddy COMPARTIDO (fuera de este repo)
               ├─ /api/*, /admin*, /uploads/*  ──► backend  (Express :3001)
               └─ resto                        ──► frontend (Next.js :3000)

frontend (servidor) ──fetch──► backend  vía API_INTERNAL_URL=http://backend:3001
backend ──POST /api/revalidate──► frontend  (ISR bajo demanda al guardar en el admin)
```

| Pieza | Carpeta | Tecnología | Puerto local |
|---|---|---|---|
| API REST + sirve el admin y las imágenes | `backend/` | Express + TS + Prisma + SQLite | 3001 |
| Panel admin (SPA) | `backend/admin/` | React 18 + Vite + Tailwind + TipTap | 5173 (proxy a 3001) |
| Web pública | `frontend/` | Next.js 14.1 App Router, `output: 'standalone'`, Tailwind | 3000 |
| Infra | raíz, `scripts/`, `.github/` | Docker Compose, GitHub Actions | — |

Servicios externos: **Stripe** (donaciones), **Resend** (emails transaccionales,
por `fetch`, sin SDK), **Mailchimp** (newsletter), **MyMemory** (traducción
ES→FR gratuita, ~500 caracteres por petición), **Google Analytics** `G-1SRJRDK6DD`.

---

## 2. «Quiero cambiar X → toca aquí»

| Cambio | Backend | Admin | Frontend |
|---|---|---|---|
| Campo nuevo en un modelo | `backend/prisma/schema.prisma` (**ASCII puro**) + ruta admin y pública del modelo | `pages/<Modelo>/Form.tsx` | `src/lib/types.ts` + página que lo pinte |
| Blog (posts) | `routes/admin/blog.ts`, `routes/public/blog.ts` (incluye `/rss`, `/related`, `/preview/:slug`) | `pages/Blog/Form.tsx`, `List.tsx` | `app/[lang]/blog/`, `components/blog/BlogCard.tsx`, `app/rss.xml/route.ts` |
| Categorías del blog | `routes/admin/categories.ts` (montada en `/api/admin/blog-categories`) | `pages/Blog/Categories.tsx` | — |
| Publicación programada | `lib/scheduler.ts` (cada 60 s) | checkbox en `pages/Blog/Form.tsx` | — |
| Proyectos | `routes/admin/projects.ts`, `routes/public/projects.ts`, `lib/projectVisibility.ts` | `pages/Projects/` | `app/[lang]/proyectos/`, `components/projects/` |
| Campañas (apadrina gallina/oveja…) | `routes/admin/campaigns.ts`, `routes/public/campaigns.ts` | `pages/Campaigns/` | `app/[lang]/campanas/`, `components/campaigns/`, `components/home/CampaignsStrip.tsx` |
| Textos editables de páginas (home, quiénes somos…) | `routes/admin/pages.ts`, `routes/public/pages.ts`, modelo `PageSection` | `pages/Pages/Editor.tsx` | la página llama `api.getPageSections('<page>')` |
| FAQ | `routes/admin/faqs.ts`, `routes/public/faqs.ts` | `pages/Faqs/List.tsx` | `app/[lang]/faq/`, `components/faq/FaqAccordion.tsx` |
| Ajustes globales (logo, contacto, IBAN, redes) | `routes/admin/settings.ts`, `routes/public/settings.ts`, modelo `Setting` (clave/valor) | `pages/Settings/General.tsx` | `api.getSettings()` en layout/footer |
| Donaciones / Stripe | `routes/public/stripe.ts` (checkout, productos, sesión), `routes/public/stripeWebhook.ts`, `routes/admin/stripe.ts` (productos), `routes/admin/donations.ts` (historial, y `/payments` con los cobros de cada suscripción), `lib/subscriptionPayments.ts` | `pages/Donations/` | `app/[lang]/colabora/` (+ `success`, `cancel`), `components/colabora/DonationWidget.tsx`, `TaxDeduction.tsx`, `app/[lang]/gracias/` |
| Contacto | `routes/public/contact.ts`, `routes/admin/contacts.ts`, `lib/mailer.ts` | `pages/Contacts/Inbox.tsx` | `app/[lang]/contacto/`, `components/ui/ContactForm.tsx` |
| Newsletter / suscriptores | `routes/public/newsletter.ts` (Mailchimp + tabla `Subscriber`), `routes/admin/subscribers.ts` (+ CSV), `lib/subscriberSource.ts` | `pages/Subscribers/List.tsx` | `components/home/NewsletterStrip.tsx`, `components/ui/NewsletterInline.tsx`, `app/[lang]/suscribete/` + `components/newsletter/NewsletterLanding.tsx` |
| «Tu santo» (captación por santo del día) | `routes/public/santoLead.ts`, `routes/admin/santoLeads.ts` (+ CSV) | dentro de `pages/Subscribers/List.tsx` | `app/[lang]/tu-santo/`, `components/tu-santo/TuSantoClient.tsx`, `lib/saints.ts` |
| Colaboración empresas | — (formulario va a la API de contacto) | — | `app/[lang]/colabora-empresas/`, `components/colabora-empresas/ColaboraEmpresasClient.tsx` |
| Emails (plantillas) | `lib/mailer.ts`: `sendContactNotification`, `sendContactConfirmation`, `sendNewsletterConfirmation`, `sendSantoWelcome`, `sendDonationThankYou`, `sendPaymentFailedNotification` | — | — |
| Subida de imágenes | `routes/admin/upload.ts` (multer + sharp → WebP q82, salvo GIF) | `components/ImageUpload.tsx`, `MediaPicker.tsx` | — |
| Redimensionado de imágenes | `middleware/imageOptimizer.ts` (`/uploads/x?w=…` → WebP cacheado en disco) | — | `src/lib/imageLoader.ts` (loader de `next/image`) |
| Usuarios y roles del admin | `routes/admin/users.ts`, `routes/admin/auth.ts`, `lib/roles.ts`, `middleware/authMiddleware.ts` | `pages/Settings/Users.tsx`, `Login.tsx`, `App.tsx` | — |
| Dashboard admin | `routes/admin/dashboard.ts` | `pages/Dashboard.tsx` | — |
| Traducción ES→FR automática | `routes/admin/translate.ts` + `lib/textUtils.ts` (`makeChunks`) | botón en `BilingualField.tsx`, `Blog/Form`, `Faqs/List`, `Pages/Editor`, `Projects/Form` | — |
| SEO: metadatos, JSON-LD | `lib/seo.ts` (`resolveMetaDescription`, máx. 155) | campos meta en cada Form | `generateMetadata` y `<script type="application/ld+json">` en cada `page.tsx` |
| SEO: sitemap, robots, llms.txt, RSS | `lib/llmsTxt.ts` + `routes/public/llms.ts` | — | `app/sitemap.ts`, `app/robots.ts`, `public/robots.txt`, rewrite `/llms.txt` en `next.config.mjs`, `app/rss.xml/route.ts` |
| Redirecciones 301 | — | — | `frontend/next.config.mjs` → `redirects()` |
| Textos fijos de la web (no editables) | — | — | `src/locales/es.json`, `fr.json` vía `t(lang, key)` de `src/lib/i18n.ts` |
| Cabecera, pie, selector de idioma | — | — | `components/layout/` |
| Cookies / analítica | — | — | `components/legal/CookieBanner.tsx`, `Analytics.tsx`, `src/lib/analytics.ts` (`trackEvent`), `components/ui/Tracked*.tsx`, `PageViewTracker.tsx` |
| Menú lateral del admin | — | `components/Sidebar.tsx`, `TopBar.tsx` | — |
| Colores / tipografía | — | `admin/tailwind.config.ts` | `frontend/tailwind.config.ts`, `src/app/globals.css` |

---

## 3. Backend (`backend/`)

### Entrada: `src/index.ts`
Orden de montaje (importa):
1. `/api/stripe/webhook` **antes** de `express.json()` (necesita el body crudo para verificar la firma).
2. CORS (`CORS_ORIGIN`, separado por comas), JSON hasta 10 MB.
3. `/uploads` → `imageOptimizer` + `express.static(UPLOAD_DIR)`.
4. `/admin/*` → SPA de `backend/admin/dist` (hay que hacer `npm run build` del admin para que el backend lo sirva).
5. Rutas públicas `/api/*` y admin `/api/admin/*`.
6. `/api/health` (`status`, `commit` y `timestamp`).
7. `errorHandler` al final. `startScheduler()` al arrancar.

### Autenticación y roles
- JWT `Bearer` en `Authorization`; el admin lo guarda en `localStorage.admin_token`.
- Roles en `lib/roles.ts`: `admin` (todo) y `donations_viewer` (solo `/api/admin/auth` y `/api/admin/donations`). Un rol desconocido se normaliza a `admin`. La sesión (`lib/session.ts`) se comprueba contra la BD en cada petición: cambiar la contraseña o borrar al usuario cierra sus sesiones al momento.
- **Bloqueo del login** (`lib/loginThrottle.ts`): 5 fallos desde una IP → 429 con `retryAfter` y espera de 1 min; cada fallo posterior la dobla (2, 4, 8…) hasta 1 h. Cada fallo caduca a las 24 h, y entrar bien perdona **solo los fallos de esa cuenta**: si los borrase todos, un `donations_viewer` podría probar contraseñas del admin sin límite entrando con la suya cada pocos intentos. Va por IP y no por cuenta porque el email del admin es público: bloqueando la cuenta, cualquiera dejaría fuera al admin. Vive en memoria: reiniciar el backend lo borra. Depende de `trust proxy` = 1 en `index.ts` (un solo proxy, Caddy); sin él todos compartirían la IP de Caddy. El intento se cuenta **antes** de comparar la contraseña, para que una ráfaga en paralelo no se cuele. `/login` solo acepta JSON (415 si no): un formulario de otra web se envía sin preflight de CORS y sus intentos falsos bloquearían al admin.
- **Trampa:** el interceptor de `admin/src/api.ts` recarga la página en cualquier 401 (sesión caducada) **menos** en `LOGIN_URL`; ahí el 401 es una contraseña mala y recargar borraba el mensaje de error.
- **Trampa:** `auth` y `donations` se montan *sin* `fullAdminOnly`; cada uno aplica su propio middleware dentro. Cualquier ruta admin nueva debe ir en el bloque `fullAdminOnly` de `index.ts`.

### Rutas
`src/routes/public/*.ts` y `src/routes/admin/*.ts`, un fichero por recurso, cada uno un `Router` de Express. El prefijo lo pone `index.ts` (ojo: `categories.ts` → `/api/admin/blog-categories`, `santoLead.ts` → `/api/santo-lead`, `llms.ts` → `/api/llms.txt`).

### Librerías (`src/lib/`)
| Fichero | Qué hace |
|---|---|
| `prisma.ts` | cliente Prisma singleton |
| `revalidate.ts` | `revalidate(paths, tags)` → POST al `/api/revalidate` del frontend; `PATHS.*` calcula qué rutas ES/FR invalidar. Silencioso si falla o no hay `REVALIDATE_SECRET` |
| `scheduler.ts` | publica posts con `scheduledAt <= now` y revalida |
| `mailer.ts` | plantillas HTML + envío por Resend. Silencioso sin `RESEND_API_KEY` |
| `roles.ts` | roles del panel |
| `loginThrottle.ts` | bloqueo progresivo del login por IP |
| `projectVisibility.ts` | visibilidad pública: solo `published`; `status` es la fase, no la visibilidad |
| `seo.ts` | meta descriptions |
| `llmsTxt.ts` | genera `/llms.txt` |
| `subscriberSource.ts` | fuentes válidas de suscriptor: `newsletter`, `landing`, `tu-santo` |
| `textUtils.ts` | `toSlug`, `makeChunks`, `htmlToMarkdown` (escapa etiquetas y filtra esquemas de URL) |

### Modelos (`prisma/schema.prisma`)
`Project`, `BlogPost`, `BlogCategory`, `PageSection` (page+section+key, valor ES/FR), `ContactMessage`, `Setting` (clave/valor), `AdminUser`, `Campaign` (importe en céntimos, muchos campos bilingües), `SantoLead`, `Subscriber`, `Faq`, `StripeProduct`, `Donation` (estados `pending|completed|failed|canceled|expired`).

Convenciones: campos bilingües con sufijo `Es`/`Fr`; listas y objetos guardados como **JSON en `String`** (`images`, `stats`, `tags`, `coverItems`, `extraItems`); importes en **céntimos**.

### Tests (`src/__tests__/`, Vitest)
Solo lógica pura de `src/lib/` (`llmsTxt`, `loginThrottle` —también la ruta `/login`—, `projectVisibility`, `roles`, `seo`, `stripe`, `subscriberSource`, `textUtils`). Para que algo sea testeable, sacarlo de la ruta a `lib/`. `npm test` / `npm run typecheck`. No hay tests de frontend ni de admin.

### Scripts (`backend/scripts/`)
`convert-uploads-to-webp.ts`, `normalize-project-desc.ts` (manuales) y `migrate-md-to-html.cjs` (**se ejecuta en cada arranque del contenedor**, debe ser idempotente).
`corregir-contenido-2026-12.cjs`: corrección de un solo uso del contenido de la BD (datos de proyectos, FAQ, erratas). Simulacro por defecto, `--aplicar` para escribir. **No meterlo en el arranque**: pisaría lo que se edite después en el panel.
`quitar-apadrinamientos.cjs`: igual (un solo uso, simulacro por defecto); quita del blog las menciones a apadrinar gallina u oveja. Si falta algún texto, no escribe nada.

---

## 4. Panel admin (`backend/admin/`)

- `src/App.tsx`: rutas bajo `/admin/`. Si el rol es `donations_viewer` solo monta `donations`.
- `src/api.ts`: axios con `baseURL: '/api'`, añade el JWT y en 401 borra el token y manda a `/admin/`.
- `src/pages/<Recurso>/List.tsx` + `Form.tsx` (patrón general). `Pages/Editor.tsx` edita `PageSection`.
- `src/components/`: `BilingualField` (campo ES/FR con botón traducir), `RichTextEditor` (**TipTap**, produce HTML), `ImageUpload`, `MediaPicker`, `IconPicker`, `ConfirmDialog`, `Sidebar`, `TopBar`.

---

## 5. Frontend (`frontend/`)

### Estructura
- `src/app/[lang]/…`: todas las páginas, `lang` = `es` | `fr`. Slugs de ruta en español también en FR (`/fr/proyectos/`, `/fr/colabora/`).
- `src/app/page.tsx` → 308 a `/es/`. `src/app/suscribete/` y `src/app/tu-santo/` son enlaces cortos para compartir que redirigen a `/es/…`.
- `src/middleware.ts`: pone la cabecera `x-lang` según la URL (la usa el layout raíz para `<html lang>`).
- `src/app/api/revalidate/route.ts`: recibe la invalidación del backend (`secret` = `REVALIDATE_SECRET`).
- `src/lib/api.ts`: fetchers del servidor (`api.getProjects`, `getBlogPost`, `getPageSections`, `getSettings`, `createCheckout`…). Las campañas usan tags `campaigns` / `campaign-<slug>`.
- `src/lib/types.ts`: tipos compartidos y `SITE_URL`.

### Revalidación (ISR)
`export const revalidate` por página: home 300 s, blog listado 600 s, blog post / proyectos / campañas / faq / colabora 3600 s, quiénes somos / qué hacemos / contacto 86400 s; `gracias`, `tu-santo`, `rss.xml` dinámicas; `colabora/success|cancel` sin caché. Además el backend invalida al guardar (ver `lib/revalidate.ts`).

### Contenido: HTML vs Markdown (trampa)
- **Blog:** `contentEs/Fr` es **HTML** (TipTap) y se pinta con `dangerouslySetInnerHTML` en `app/[lang]/blog/[slug]/page.tsx`. Solo lo escriben admins.
- **Tarjetas de proyecto** (`ProjectCard`): usan `seoDescEs/Fr` (texto plano que calcula la API), no `descEs/Fr`: la descripción es Markdown y se verían los `**`.
- **Proyectos:** el admin envía HTML, el backend lo convierte a **Markdown** con `htmlToMarkdown` al guardar, y el frontend lo pinta con `react-markdown` + `remark-gfm`.

### Variables de entorno (sí las hay)
- `API_INTERNAL_URL` (runtime, servidor) → `http://backend:3001` en Docker.
- `NEXT_PUBLIC_API_URL` (se hornea en build, `ARG` del Dockerfile) → la usan componentes cliente (`TuSantoClient`, `SponsorButton`, `ColaboraEmpresasClient`).
- `REVALIDATE_SECRET`.

---

## 6. Infraestructura y despliegue

- **Producción:** VPS Hetzner compartido, `/root/fundacion`, contenedores `fundacion-backend-1` y `fundacion-frontend-1`. Detalle y normas en `C:\proyectos\INFRAESTRUCTURA.md` (leer antes de tocar servidor).
- **Proxy:** Caddy **compartido** entre proyectos, no definido aquí. El `Caddyfile` de la raíz es histórico/referencia; no lo usa el compose.
- **Despliegue: se compila en local, nunca en el servidor** (desde 2026-12-10). `bash scripts/desplegar.sh` (Git Bash, en `master` ya subido): `docker buildx --platform linux/arm64` de las dos imágenes con etiqueta = commit corto → `docker save | gzip | ssh maraya docker load` → `scp` del `docker-compose.yml` y `scripts/update.sh` → `update.sh <sha>` en el servidor (pone `APP_TAG` en `.env` y `docker compose up -d --no-build`) → espera a que `/api/health` devuelva `commit` = sha y `/es/` dé 200 → borra imágenes `fundacion-*` salvo la actual y la anterior.
  - Por qué: el VPS es compartido y con 4 GB; los `next build` allí despertaron al OOM killer contra otros proyectos.
  - Vuelta atrás: `ssh maraya 'cd /root/fundacion && bash scripts/update.sh <sha-anterior>'`.
  - Todas las etapas de compilación (Next, Vite, `tsc`, `prisma generate`) van en la plataforma nativa (`FROM --platform=$BUILDPLATFORM`): sale JS. Solo la imagen final es arm64 (con QEMU): su `npm ci --omit=dev` trae `sharp` para arm64. El motor de Prisma para arm64 sale del `binaryTargets` del schema (`linux-musl-arm64-openssl-3.0.x`); si se cambia la imagen base (no alpine u otro OpenSSL), hay que cambiarlo. Con todo en QEMU el backend tardaba 22 min; así, ~2 min (y ~5 el frontend sin caché).
  - El servidor ya no hace `git pull`: su checkout de `/root/fundacion` queda viejo salvo compose y `update.sh`, que copia el script. No borrar la red `fundacion_default`: el Caddy compartido está conectado a ella.
  - `GIT_COMMIT` entra como build-arg en el backend y lo devuelve `/api/health` (`dev` en local).
- **CI** `.github/workflows/deploy.yml` (nombre «Tests»): en cada push a `master`, `npm ci` + `prisma generate` + `tsc --noEmit` + `npm test` (solo backend). **Ya no despliega.**
- **Trampa:** el build del frontend descarga la fuente Inter de Google. Si falla con «Failed to fetch `Inter`» y `ETIMEDOUT` a los pocos ms, es el límite de 250 ms por IP de Node, no un corte de red: por eso `frontend/Dockerfile` lo sube con `NODE_OPTIONS`.
- **Arranque del backend** (`backend/Dockerfile` CMD): `prisma db push` → `seed.js` → `migrate-md-to-html.cjs` → `node dist/index.js`.
  - No hay migraciones: el schema se aplica con `db push` en cada arranque. Un cambio destructivo del schema se aplica en producción al desplegar.
  - El seed corre siempre: settings y `PageSection` se hacen con `upsert`; el primer admin, solo si no hay ningún usuario (**nunca poner ahí usuarios ni contraseñas: el repo es público y antes la del visor se restablecía en cada arranque**); el contenido de ejemplo solo una vez (marcador `Setting._initialSeeded`).
- **Volúmenes:** `sqlite_data` (`/data/prod.db`) y `uploads_data` (`/app/uploads`).
- **Backups:** `.github/workflows/backup.yml`, diario 03:00 UTC, baja `prod.db` y la commitea.
- **Variables backend** (`docker-compose.yml`, valores en `.env` del servidor): `JWT_SECRET` (también se usa como `REVALIDATE_SECRET`), `DOMAIN`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `CONTACT_EMAIL`, `MAILCHIMP_*`.
- `frontend/nginx.conf` es residuo de cuando el frontend era export estático; hoy corre `node server.js` (standalone).
- `scripts/`: `setup-server.sh`, `deploy.sh` (primer despliegue, histórico: compila en el servidor), `desplegar.sh` (deploy normal desde local), `update.sh` (activa en el servidor una etiqueta ya cargada), `switch-domain.sh`, `backup-db.sh`.

### Ficheros sueltos en la raíz
HTML/TXT de planes (`plan-seo-editorial.html`, `seo-estrategia.html`, `blog-plan-keywords.html`, `plan-colaboracion-empresarial.*`, `empresas-colaboradoras.html`) son documentos de trabajo, no parte de la web. `proyectos-doc/` (sin versionar) guarda borradores de proyectos.

---

## 7. Trampas conocidas

- `schema.prisma` debe ser **ASCII puro** (el parser rechaza acentos y emojis, también en comentarios). Comprobar con `grep -Pn '[^\x00-\x7F]' backend/prisma/schema.prisma`.
- No importar tipos de modelo (`BlogPost`, `Prisma`…) de `@prisma/client` en rutas: derivarlos con `typeof x[0]`.
- Campo booleano nuevo con filas existentes: darle un `@default` que no oculte datos (ver `Project.published` = `true`).
- Al crear una ruta admin que cambie contenido público, llamar a `revalidate(PATHS.…)`; si no, la web tarda hasta el `revalidate` de la página. Hoy solo revalidan `blog`, `campaigns`, `pages` y `projects`; **FAQ y ajustes, que sí se ven en la web, no**. (Las categorías del blog no hace falta: el post guarda su categoría como texto.)
- Webhook Stripe: solo una donación `pending` pasa a `expired`; nunca se pisa un estado terminal (carrera entre eventos). `invoice.payment_succeeded` devuelve a `completed` solo las `failed`: Stripe reintenta las renovaciones durante días y, sin esto, una suscripción que ya cobra se quedaba como fallida en el panel. `invoice.payment_failed` nunca pisa `canceled`: el último fallo y la cancelación llegan casi a la vez y en cualquier orden. Las renovaciones **no se guardan** en la BD (`paidAt` es el primer cobro): el historial completo de cobros está en Stripe, y el panel lo lee en vivo (`GET /api/admin/donations/payments?ids=`; importes ya sin devoluciones; `donations_viewer` solo recibe las `completed`: el recorte se hace en la API, no en la pantalla). Va aparte del listado para que un Stripe caído no deje la pantalla vacía; el mes es el de la renovación y al lado va la fecha real de cobro, que con reintentos puede ser días después. `donorName` es lo que se escribe en el formulario y suele llevar un concepto («… para orfanato»); el nombre y apellidos es `donorFullName`, el titular de la tarjeta en Stripe, que guarda `checkout.session.completed` (`lib/donorName.ts`; si es una sola palabra se descarta). El panel usa el más completo de ese DNI, solo si contiene al de la fila (el DNI se teclea a mano y la tarjeta puede ser de otra persona), y enseña el resto como concepto. Tests en `stripeWebhook.test.ts`, con eventos firmados.
- Ruta pública nueva de proyectos: filtrar con `buildPublicProjectWhere` / `isPubliclyVisible` para no filtrar borradores.
- **Apadrinamientos retirados** (dic. 2026, decisión del usuario): no hay campañas en la BD. El código de campañas sigue y se activa solo al crear una en el panel. Mientras no haya, `/campanas/` redirige a `/colabora/`, y los enlaces antiguos de gallina y oveja también (307 en `next.config.mjs`; **quitar esas redirecciones si se vuelven a usar esos slugs**).
- `campanas/[slug]` **no lleva `generateStaticParams`** a propósito: si al compilar la lista sale vacía, Next trata la ruta como estática y, como el layout raíz usa `headers()`, todo slug da 500 (`DYNAMIC_SERVER_USAGE`) en vez de 404. A `blog/[slug]` y `proyectos/[slug]` les pasaría lo mismo si se compilan sin acceso a la API.
- `trailingSlash: true` en Next: las URLs internas y los `PATHS` de revalidación terminan en `/`.
- `notFound()` en `[lang]/layout.tsx` **no basta**: Next 14 renderiza la página en paralelo al layout, así que una página que indexe por `lang` (`defaults[lang][0]`) revienta igualmente con `/wp-admin/` o `/xx/` (404 hacia fuera, `TypeError` en los logs). La home hace su propio `if (!isValidLang(lang)) notFound()`; cualquier página nueva que use `lang` como índice, igual.
- **`Project.stats` no se puede editar desde el panel** (el formulario no lo muestra ni lo envía). Si se reaprovecha una ficha para otro proyecto, se queda con los datos del anterior: así acabó la granja con «300 niños, 12 profesores». La etiqueta se guarda solo en español; la traducción al francés está en `frontend/src/lib/projectStats.ts`.
- **Datos que se repiten en varios sitios** (nº de niños, zona de los orfanatos, año de constitución, estado de los proyectos): están a la vez en la BD (home, fichas, FAQ, blog) y en el código (`ColaboraEmpresasClient.tsx`, `mailer.ts`, `llmsTxt.ts`, `DonationWidget.tsx`). Al cambiar uno, buscar los demás. Referencia (dic. 2026): constituida en 2021; «+60» niños; 10 € = cuidado de una gallina un mes; 100 € = formación de una madre un mes; orfanatos en Porto-Novo, Sakété, Ketou y Affamey («sur de Benín», no «región de Cotonou»).
- **Deducción del 45 %** (art. 19 Ley 49/2002): a partir del tercer año seguido donando a la misma entidad sin bajar el importe. Está en `TaxDeduction.tsx`, dos FAQ y un post del blog.
