// CALCO · motor/espejo.mjs  (Módulo 1 — el Espejo / lente OPERAR)
// Traduce el DOM de CUALQUIER página a un menú de texto plano con IDs cortos.
// En vez de mandarle a la IA el HTML crudo (miles de tokens, basura, alucinación),
// devuelve un menú limpio tipo CLI:
//     [1] link "Inicio"
//     [7] button "Generar"      (deshabilitado)
//     [12] input "Prompt"  (text)
//
// CLAVE de robustez: no usamos coordenadas ni selectores frágiles.
// Mientras extraemos, ETIQUETAMOS cada elemento interactivo con data-lm-id="N"
// dentro del propio DOM. El Ejecutor hace click('[data-lm-id="7"]') y golpea
// el elemento exacto, sin adivinar.
//
// Uso (CLI de prueba):
//   node motor/espejo.mjs --url "https://news.ycombinator.com"
//   node motor/espejo.mjs --cdp 9334   (reusar Chrome real ya abierto por sesion abrir)
//   node motor/espejo.mjs --cdp 9334 --json
//
// Exporta { extraer(page) } para que el resto del motor lo reuse.
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// El corazón: corre DENTRO de la página (cero HTML afuera, milisegundos).
// Recorre los elementos interactivos visibles, los etiqueta con data-lm-id y devuelve
// una lista liviana. También recoge los encabezados como contexto de "dónde estoy".
export async function extraer(page) {
  return await page.evaluate(() => {
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return false;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || s.display === 'none' || s.opacity === '0') return false;
      if (el.closest('[aria-hidden="true"]')) return false;
      return true;
    };
    const limpiar = (t) => (t || '').replace(/\s+/g, ' ').trim().slice(0, 120);

    const SEL = [
      'a[href]', 'button', 'input:not([type=hidden])', 'textarea', 'select',
      '[contenteditable="true"]', '[role=button]', '[role=link]', '[role=tab]',
      '[role=checkbox]', '[role=radio]', '[role=switch]', '[role=menuitem]',
      '[role=combobox]', '[role=option]', '[onclick]',
    ].join(',');

    const nodos = [...document.querySelectorAll(SEL)].filter(visible);
    const vistos = new Set();
    const items = [];
    let id = 0;

    for (const el of nodos) {
      if (vistos.has(el)) continue;
      vistos.add(el);

      const tag = el.tagName.toLowerCase();
      const role = el.getAttribute('role') || (tag === 'a' ? 'link' : tag === 'button' ? 'button' : tag);
      const type = el.getAttribute('type') || '';
      let label = limpiar(
        el.getAttribute('aria-label') ||
        el.innerText ||
        el.value ||
        el.getAttribute('placeholder') ||
        el.getAttribute('data-placeholder') ||
        el.getAttribute('title') ||
        el.getAttribute('alt') ||
        el.getAttribute('name') || ''
      );

      // Botón gráfico sin texto: recuperar el nombre del ícono antes de descartar
      if (!label) {
        const icon = el.querySelector('.material-icons, .material-symbols-outlined, [class*="material-icon" i], i[class*="icon" i]');
        const svg = el.querySelector('svg');
        const useHref = svg && svg.querySelector('use') && (svg.querySelector('use').getAttribute('href') || svg.querySelector('use').getAttribute('xlink:href') || '');
        const ico = limpiar(
          (icon && icon.textContent) ||
          (svg && svg.getAttribute('aria-label')) ||
          (svg && svg.querySelector('title') && svg.querySelector('title').textContent) ||
          (useHref ? useHref.split(/[#/]/).pop() : '') || ''
        );
        if (ico) label = `⚙ ${ico}`;
      }
      if (!label && !['input', 'textarea', 'select'].includes(tag)) continue;

      el.setAttribute('data-lm-id', String(++id));
      const disabled = el.disabled || el.getAttribute('aria-disabled') === 'true';
      items.push({ id, role, type, label: label || `(${tag} sin texto)`, disabled });
    }

    const headings = [...document.querySelectorAll('h1,h2,h3')]
      .filter(visible).map((h) => limpiar(h.innerText)).filter(Boolean).slice(0, 8);

    return { url: location.href, title: document.title, headings, items };
  });
}

// Formatea la lista como menú de texto plano (lo que ve la IA)
export function aMenu({ url, title, headings, items }) {
  const L = [];
  L.push(`# ${title}`);
  L.push(`@ ${url}`);
  if (headings.length) L.push(`~ ${headings.join('  ·  ')}`);
  L.push('');
  for (const it of items) {
    const t = it.type && it.type !== it.role ? `:${it.type}` : '';
    const off = it.disabled ? '  (deshabilitado)' : '';
    L.push(`[${it.id}] ${it.role}${t} "${it.label}"${off}`);
  }
  return L.join('\n');
}

// CLI de prueba
const esMain = process.argv[1] && import.meta.url === `file://${path.resolve(process.argv[1])}`;
if (esMain) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
  const url = arg('--url');
  const cdp = arg('--cdp');
  const json = process.argv.includes('--json');

  let ctx, page, cerrar;
  if (cdp) {
    const b = await chromium.connectOverCDP(`http://127.0.0.1:${cdp}`);
    const c = b.contexts()[0];
    page = c.pages().find((p) => !/^chrome|^about:|^devtools/.test(p.url())) || c.pages()[0];
    cerrar = () => b.close();
  } else if (url) {
    ctx = await chromium.launchPersistentContext(path.join(__dirname, '..', '.profile-espejo'), {
      headless: true, channel: 'chrome', viewport: { width: 1440, height: 900 },
    });
    page = ctx.pages()[0] || (await ctx.newPage());
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(1500);
    cerrar = () => ctx.close();
  } else {
    console.error('uso: node motor/espejo.mjs --url <url>   |   --cdp <puerto>   [--json]');
    process.exit(1);
  }

  const snap = await extraer(page);
  if (json) {
    console.log(JSON.stringify(snap, null, 2));
  } else {
    console.log(aMenu(snap));
    console.log(`\n— ${snap.items.length} elementos interactivos —`);
  }
  await cerrar();
}
