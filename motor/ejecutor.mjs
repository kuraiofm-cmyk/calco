// CALCO · motor/ejecutor.mjs  (Módulo 2 — el Ejecutor)
// Recibe un comando estilo CLI y lo ejecuta sobre el elemento EXACTO,
// usando las marcas data-lm-id que dejó el Espejo. Cero coordenadas, cero adivinanza.
//
// Comandos soportados:
//   click(7)                 · clic en el elemento 7
//   type(2, "texto")         · escribe texto en el elemento 2
//   select(5, "Opción")      · elige una opción en un <select>
//   key("Enter")             · pulsa una tecla global
//   scroll("down" | 9)       · baja la página, o lleva el elemento 9 a la vista
//   goto("https://...")      · navega a otra URL
//   read(3)                  · devuelve el texto del elemento 3
//   upload(14, "/ruta.png")  · sube un archivo
//   wait(1500)               · espera N milisegundos
//
// Devuelve { ok, accion, detalle }.

export function parse(linea) {
  const m = String(linea).trim().match(/^(\w+)\s*\((.*)\)\s*;?\s*$/s);
  if (!m) return null;
  const accion = m[1].toLowerCase();
  const args = [];
  const re = /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^,]+)/g;
  let x;
  for (const raw of (m[2].match(re) || [])) {
    x = raw.trim();
    if (x === '') continue;
    if ((x.startsWith('"') && x.endsWith('"')) || (x.startsWith("'") && x.endsWith("'"))) {
      args.push(x.slice(1, -1).replace(/\\(.)/g, '$1'));
    } else if (/^\d+$/.test(x)) {
      args.push(Number(x));
    } else {
      args.push(x);
    }
  }
  return { accion, args };
}

import { pausa, escribirHumano, moverYClickear } from './humano.mjs';

const loc = (page, id) => page.locator(`[data-lm-id="${id}"]`).first();

// Guard de seguridad: acciones irreversibles requieren --operar explícito
const PELIGRO = /\b(publicar|publish|post|compartir|share|seguir|follow|dejar de seguir|unfollow|me gusta|like|comentar|comment|enviar mensaje|send message|mensaje directo|direct message|\bdm\b|suscribir|subscribe|comprar|buy|pagar|\bpay\b|checkout|finalizar compra|eliminar|borrar|delete|remove|desactivar|deactivate|cerrar (la )?cuenta|delete account|archivar|reportar|report|bloquear|block)\b/i;

async function etiquetaDe(page, id) {
  try { return await loc(page, id).evaluate((n) => (n.getAttribute('aria-label') || n.innerText || n.value || '').slice(0, 80)); }
  catch { return ''; }
}

export async function ejecutar(page, comando, { seguro = true } = {}) {
  const p = typeof comando === 'string' ? parse(comando) : comando;
  if (!p) return { ok: false, accion: 'parse', detalle: `no entiendo: ${comando}` };
  const { accion, args } = p;
  try {
    if (seguro && ['click', 'type', 'select', 'key'].includes(accion)) {
      const etq = accion === 'key' ? String(args[0]) : await etiquetaDe(page, args[0]);
      if (PELIGRO.test(etq)) {
        return { ok: false, bloqueado: true, accion, detalle: `BLOQUEADO: "${etq.trim()}" parece acción irreversible. Usa --operar para autorizar.` };
      }
    }
    switch (accion) {
      case 'click': {
        const el = loc(page, args[0]);
        await el.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
        await pausa(150, 500);
        if (!(await moverYClickear(page, el))) await el.click({ timeout: 8000 });
        return { ok: true, accion, detalle: `click(${args[0]})` };
      }
      case 'type': {
        const el = loc(page, args[0]);
        await el.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
        if (!(await moverYClickear(page, el))) await el.click({ timeout: 8000 });
        await pausa(120, 380);
        const editable = await el.evaluate((n) => n.getAttribute('contenteditable') === 'true').catch(() => false);
        if (!editable) await el.fill('', { timeout: 8000 }).catch(() => {});
        else { await page.keyboard.press('Control+A').catch(() => {}); }
        await escribirHumano(page, String(args[1]));
        return { ok: true, accion, detalle: `type(${args[0]}, "${args[1]}")` };
      }
      case 'select': {
        await loc(page, args[0]).selectOption({ label: String(args[1]) }, { timeout: 8000 });
        return { ok: true, accion, detalle: `select(${args[0]}, "${args[1]}")` };
      }
      case 'key': {
        await page.keyboard.press(String(args[0]));
        return { ok: true, accion, detalle: `key("${args[0]}")` };
      }
      case 'scroll': {
        if (typeof args[0] === 'number') {
          await loc(page, args[0]).scrollIntoViewIfNeeded({ timeout: 5000 });
        } else {
          const dir = (args[0] || 'down').toLowerCase();
          await page.mouse.wheel(0, dir === 'up' ? -800 : 800);
        }
        return { ok: true, accion, detalle: `scroll(${args[0]})` };
      }
      case 'goto': {
        await page.goto(String(args[0]), { waitUntil: 'domcontentloaded', timeout: 30000 });
        return { ok: true, accion, detalle: `goto("${args[0]}")` };
      }
      case 'read': {
        const txt = await loc(page, args[0]).innerText({ timeout: 5000 });
        return { ok: true, accion, detalle: `read(${args[0]})`, valor: txt };
      }
      case 'upload': {
        const el = loc(page, args[0]);
        const [chooser] = await Promise.all([
          page.waitForEvent('filechooser', { timeout: 12000 }),
          (async () => { if (!(await moverYClickear(page, el))) await el.click({ timeout: 8000 }); })(),
        ]);
        await chooser.setFiles(String(args[1]));
        return { ok: true, accion, detalle: `upload(${args[0]}, "${args[1]}")` };
      }
      case 'wait': {
        await page.waitForTimeout(Number(args[0]) || 1000);
        return { ok: true, accion, detalle: `wait(${args[0]})` };
      }
      default:
        return { ok: false, accion, detalle: `acción desconocida: ${accion}` };
    }
  } catch (e) {
    return { ok: false, accion, detalle: `falló ${accion}(${args.join(', ')}): ${e.message.split('\n')[0]}` };
  }
}
