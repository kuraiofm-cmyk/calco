// CALCO · motor/navegador.mjs  (Módulos 3+4+5 — la consola del motor)
// Une todo en una sola sesión coherente:
//   · ver()            → snapshot del Espejo como menú de texto (lente OPERAR)
//   · hacer(cmd)       → ejecuta un comando y re-observa. Graba el paso.
//   · mirar(id?)       → lente MIRAR: screenshot + paleta hex + tipografías
//   · guardarPlaybook  → cristaliza la secuencia aprendida en JSON
//   · reproducir       → re-ejecuta el playbook SIN cerebro (0 tokens)
//
// Filosofía: replay (0 tokens) → operar (texto) → mirar (1 foto). Nunca stream de visión.
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extraer, aMenu } from './espejo.mjs';
import { ejecutar } from './ejecutor.mjs';
import * as sesiones from './sesiones.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.join(__dirname, '..');
const PLAYBOOKS = path.join(RAIZ, 'playbooks');
const SHOTS = path.join(RAIZ, 'out', 'shots');

export class Navegador {
  constructor(page, owner) { this.page = page; this._owner = owner; this.snap = null; this.registro = []; this.grabando = true; this.seguro = true; }

  // Conexión: por servicio (sesión persistente), CDP directo, o Chrome nuevo.
  // ligero=true: bloquea imágenes/media/fonts → menos CPU/RAM, más rápido (ideal para scraping DOM).
  static async abrir({ servicio, cdp, url, perfil = '.profile-calco', headed = false, ligero = false } = {}) {
    if (servicio) { const s = await sesiones.asegurar(servicio); cdp = s.puerto; if (!url) url = s.url; }
    if (cdp) {
      const b = await chromium.connectOverCDP(`http://127.0.0.1:${cdp}`);
      const c = b.contexts()[0];
      const page = c.pages().find((p) => !/^chrome|^about:|^devtools/.test(p.url())) || c.pages()[0];
      if (url) await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
      return new Navegador(page, { close: () => b.close() });
    }
    const ctx = await chromium.launchPersistentContext(path.join(RAIZ, perfil), {
      headless: !headed, channel: 'chrome', viewport: { width: 1440, height: 900 },
      args: ['--disable-gpu', '--disable-dev-shm-usage', '--disable-extensions', '--disable-background-networking'],
    });
    if (ligero) {
      await ctx.route('**/*', (route) => {
        const t = route.request().resourceType();
        return ['image', 'media', 'font'].includes(t) ? route.abort() : route.continue();
      });
    }
    const page = ctx.pages()[0] || (await ctx.newPage());
    if (url) await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(ligero ? 600 : 1200);
    return new Navegador(page, ctx);
  }

  // Lente OPERAR: menú de texto plano de la página actual
  async ver() { this.snap = await extraer(this.page); return aMenu(this.snap); }

  async hacer(cmd, nota) {
    const r = await ejecutar(this.page, cmd, { seguro: this.seguro });
    if (r.ok && this.grabando && !['read'].includes(r.accion)) this.registro.push({ cmd, nota });
    await this.page.waitForTimeout(800);
    const menu = await this.ver();
    return { ...r, menu };
  }

  // Lente MIRAR: screenshot + datos duros del DOM (paleta hex, tipografías)
  async mirar(id, nombre = 'mirada') {
    fs.mkdirSync(SHOTS, { recursive: true });
    const png = path.join(SHOTS, `${nombre}.png`);
    const target = id != null ? this.page.locator(`[data-lm-id="${id}"]`).first() : this.page;
    await target.screenshot({ path: png }).catch(async () => { await this.page.screenshot({ path: png, fullPage: false }); });
    const ficha = await this.page.evaluate((selId) => {
      const muestra = selId != null
        ? [document.querySelector(`[data-lm-id="${selId}"]`)].filter(Boolean)
        : [...document.querySelectorAll('body *')].slice(0, 1500);
      const cuenta = {}, fuentes = {};
      const add = (o, k) => { if (k) o[k] = (o[k] || 0) + 1; };
      for (const el of muestra) {
        const r = el.getBoundingClientRect && el.getBoundingClientRect();
        if (r && (r.width < 4 || r.height < 4)) continue;
        const s = getComputedStyle(el);
        const toHex = (c) => { const m = c.match(/\d+/g); if (!m || (m[3] !== undefined && +m[3] === 0)) return null;
          return '#' + m.slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join(''); };
        add(cuenta, toHex(s.color)); add(cuenta, toHex(s.backgroundColor));
        add(fuentes, (s.fontFamily || '').split(',')[0].replace(/['"]/g, '').trim());
      }
      const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
      const ref = selId != null ? getComputedStyle(muestra[0] || document.body) : getComputedStyle(document.body);
      return {
        paleta: top(cuenta, 6),
        tipografias: top(fuentes, 4),
        muestra_elemento: selId != null ? {
          color: ref.color, fondo: ref.backgroundColor, fuente: ref.fontFamily.split(',')[0],
          tamano: ref.fontSize, peso: ref.fontWeight, interlineado: ref.lineHeight,
          radio: ref.borderRadius, sombra: ref.boxShadow, padding: ref.padding,
        } : null,
      };
    }, id ?? null);
    return { foto: png, ...ficha };
  }

  // Grabador: cristaliza la secuencia aprendida en JSON
  guardarPlaybook(nombre, { meta = '', urlInicial } = {}) {
    fs.mkdirSync(PLAYBOOKS, { recursive: true });
    const pb = { nombre, meta, urlInicial: urlInicial || this.page.url(), pasos: this.registro };
    const f = path.join(PLAYBOOKS, `${nombre}.json`);
    fs.writeFileSync(f, JSON.stringify(pb, null, 2));
    return f;
  }

  // Replay: re-ejecuta sin cerebro. Sustituye {{param}}. Avisa si algo se rompe.
  async reproducir(nombre, params = {}) {
    const f = path.join(PLAYBOOKS, `${nombre}.json`);
    if (!fs.existsSync(f)) return { ok: false, motivo: 'no_existe', necesitaAprender: true };
    const pb = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (pb.urlInicial) await this.page.goto(pb.urlInicial, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
    await this.ver();
    const sub = (s) => String(s).replace(/\{\{(\w+)\}\}/g, (_, k) => params[k] ?? '');
    for (const [i, paso] of pb.pasos.entries()) {
      const cmd = sub(paso.cmd);
      const r = await ejecutar(this.page, cmd, { seguro: this.seguro });
      await this.page.waitForTimeout(700);
      await this.ver();
      if (!r.ok) return { ok: false, motivo: 'paso_roto', enPaso: i, cmd, detalle: r.detalle, necesitaAprender: true };
    }
    return { ok: true, pasos: pb.pasos.length };
  }

  async cerrar() { await this._owner.close(); }
}
