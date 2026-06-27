// CALCO · motor/web.mjs  (punto de entrada CLI)
// Convierte cualquier web en un menú de texto para la IA.
// Regla de eficiencia: playbook (0 tokens) → operar (texto) → mirar (foto).
//
// Uso:
//   node motor/web.mjs ver <url>                    · menú de texto de la página
//   node motor/web.mjs ver --cdp 9334               · sobre tu Chrome real ya abierto
//   node motor/web.mjs mirar <url> [id] [--name n]  · foto + paleta de colores
//   node motor/web.mjs hacer "click(7)" --cdp 9334  · ejecuta un comando
//   node motor/web.mjs hacer "type(3,'hola')" --en <servicio>
//   node motor/web.mjs reproducir <playbook>        · replay (0 tokens)
//   node motor/web.mjs playbooks                    · lista tareas grabadas
//   node motor/web.mjs diag <url>                   · JSON con todos los interactivos
//   node motor/web.mjs shot <url> [--out archivo]   · screenshot rápido
//   node motor/web.mjs sesion abrir <nombre> <url>  · login manual (primera vez)
//   node motor/web.mjs sesion estado                · qué sesiones están vivas
import { Navegador } from './navegador.mjs';
import * as sesiones from './sesiones.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const A = process.argv.slice(2);
const cmd = A[0];
const flag = (k) => { const i = A.indexOf(k); return i > -1 ? A[i + 1] : undefined; };
const kv = () => Object.fromEntries(A.filter((x) => x.startsWith('--') && x.includes('='))
  .map((x) => x.slice(2).split('=')));
const cdp = flag('--cdp');
const operar = A.includes('--operar');
const posicional = A.slice(1).find((x) => !x.startsWith('--'));

function conexion(arg) {
  if (cdp) return { cdp };
  if (arg && /^https?:/.test(arg)) return { url: arg };
  if (arg && sesiones.registro()[arg]) return { servicio: arg };
  return { url: arg };
}
async function abrirNav(arg, ligero = false) { const n = await Navegador.abrir({ ...conexion(arg), ligero }); n.seguro = !operar; return n; }

try {
  switch (cmd) {
    case 'sesion': {
      const sub = A[1]; const serv = A[2]; const url = A[3];
      if (sub === 'abrir') { const s = sesiones.abrir(serv, url); console.log(`Ventana abierta para '${serv}' (perfil ${s.perfil}, puerto ${s.puerto}). Inicia sesion a mano y dejala abierta.`); }
      else if (sub === 'arrancar') { const s = await sesiones.asegurar(serv); console.log(`'${serv}' viva en background (puerto ${s.puerto}).`); }
      else if (sub === 'cerrar') { sesiones.cerrar(serv); console.log(`'${serv}' apagada (el login persiste en disco).`); }
      else {
        const e = sesiones.estado();
        if (!e.length) { console.log('(sin sesiones registradas)'); break; }
        for (const s of e) console.log(`${s.viva ? '[viva]' : '[parada]'} ${s.serv.padEnd(12)} puerto ${s.puerto}  ${s.url || ''}`);
      }
      break;
    }
    case 'ver': {
      const nav = await abrirNav(posicional, true);
      console.log(await nav.ver());
      console.log(`\n— ${nav.snap.items.length} elementos —`);
      await nav.cerrar(); break;
    }
    case 'mirar': {
      const id = A.slice(1).filter((x) => !x.startsWith('--') && /^\d+$/.test(x))[0];
      const url = A.slice(1).find((x) => !x.startsWith('--') && !/^\d+$/.test(x));
      const nav = await abrirNav(url);
      await nav.ver();
      const m = await nav.mirar(id != null ? Number(id) : null, flag('--name') || 'mirada');
      console.log(JSON.stringify(m, null, 2));
      await nav.cerrar(); break;
    }
    case 'hacer': {
      const serv = flag('--en');
      const nav = await abrirNav(serv || (posicional && posicional.startsWith('http') ? posicional : undefined));
      const r = await nav.hacer(posicional);
      console.log(r.ok ? `OK · ${r.detalle}` : `${r.bloqueado ? '' : 'FALLO · '}${r.detalle}`);
      console.log(r.menu);
      await nav.cerrar(); break;
    }
    case 'reproducir': {
      const nav = await abrirNav(flag('--en'));
      const r = await nav.reproducir(posicional, kv());
      console.log(JSON.stringify(r));
      await nav.cerrar(); break;
    }
    case 'playbooks': {
      const dir = path.join(__dirname, '..', 'playbooks');
      const pbs = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
      if (!pbs.length) { console.log('(aun no hay tareas grabadas)'); break; }
      for (const f of pbs) { const pb = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
        console.log(`· ${pb.nombre}  —  ${pb.meta}  (${pb.pasos.length} pasos)`); }
      break;
    }
    case 'shot': {
      const nav = await abrirNav(posicional, false);
      const out = flag('--out') || path.join(__dirname, '..', 'out', 'shots', `shot-${Date.now()}.png`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      await nav.page.screenshot({ path: out, fullPage: A.includes('--full') });
      console.log(`Screenshot: ${out}`);
      await nav.cerrar(); break;
    }
    case 'diag': {
      const nav = await abrirNav(posicional, true);
      await nav.ver();
      console.log(JSON.stringify({ url: nav.snap.url, title: nav.snap.title,
        headings: nav.snap.headings, interactivos: nav.snap.items.length,
        items: nav.snap.items }, null, 2));
      await nav.cerrar(); break;
    }
    default:
      console.log('Uso: node motor/web.mjs <ver|mirar|hacer|shot|diag|reproducir|playbooks|sesion> [args]');
      console.log('Ver README.md para ejemplos completos.');
  }
} catch (e) { console.error('calco error:', e.message.split('\n')[0]); process.exit(1); }
