// CALCO · motor/sesiones.mjs  (gestor de sesiones persistentes)
// "Un cajón por herramienta." Cada servicio tiene su perfil de Chrome dedicado que
// guarda el login EN DISCO y queda vivo entre usos. Logueas UNA vez (headed);
// de ahí en más el motor reusa esa sesión sin re-loguear.
//
//   calco sesion abrir <servicio> <url>   · ventana headed para login manual (1a vez)
//   calco sesion arrancar <servicio>      · deja la sesión en background (headless)
//   calco sesion estado                   · qué sesiones existen y cuáles están vivas
//   calco sesion cerrar <servicio>        · apaga ese Chrome (el login persiste en disco)
import { spawn, execSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.join(__dirname, '..');
const REG = path.join(RAIZ, '.sesiones', 'registro.json');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// UA real de Chrome (sin "HeadlessChrome"): borra la señal #1 que delata el modo headless.
const UA_REAL = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36';

function cargar() {
  if (!fs.existsSync(REG)) { fs.mkdirSync(path.dirname(REG), { recursive: true }); fs.writeFileSync(REG, JSON.stringify({}, null, 2)); }
  return JSON.parse(fs.readFileSync(REG, 'utf8'));
}
function guardar(r) { fs.writeFileSync(REG, JSON.stringify(r, null, 2)); }

// ¿Responde el puerto CDP? = sesión viva en este momento.
export function viva(puerto) {
  try { execSync(`curl -s --max-time 2 http://127.0.0.1:${puerto}/json/version`, { stdio: 'pipe' }); return true; }
  catch { return false; }
}

export function registro() { return cargar(); }

export function definir(serv, { url, puerto, perfil } = {}) {
  const r = cargar();
  const prev = r[serv] || {};
  const usados = Object.values(r).map((s) => s.puerto);
  const nuevoPuerto = puerto || prev.puerto || (9350 + Object.keys(r).length);
  r[serv] = {
    perfil: perfil || prev.perfil || `.sesiones/${serv}`,
    puerto: usados.includes(nuevoPuerto) && !prev.puerto ? nuevoPuerto + 1 : nuevoPuerto,
    url: url || prev.url || '',
  };
  guardar(r); return r[serv];
}

function lanzar(s, { headless }) {
  const dir = path.join(RAIZ, s.perfil);
  for (const f of ['SingletonLock', 'SingletonSocket', 'SingletonCookie']) { try { fs.unlinkSync(path.join(dir, f)); } catch {} }
  const args = [
    `--remote-debugging-port=${s.puerto}`, `--user-data-dir=${dir}`,
    '--remote-allow-origins=*', '--no-first-run', '--no-default-browser-check', '--no-service-autorun',
    ...(headless ? ['--headless=new', '--window-size=1440,900', `--user-agent=${UA_REAL}`] : []),
    '--disable-blink-features=AutomationControlled',
    s.url || 'about:blank',
  ];
  const p = spawn(CHROME, args, { stdio: 'ignore', detached: true }); p.unref();
}

// Login a mano (ventana visible).
export function abrir(serv, url) { const s = definir(serv, { url }); lanzar(s, { headless: false }); return s; }

// Asegura que la sesión esté viva (la levanta headless si hacía falta).
export async function asegurar(serv) {
  const r = cargar(); const s = r[serv];
  if (!s) throw new Error(`sesión '${serv}' no registrada. Usa: calco sesion abrir ${serv} <url>`);
  if (viva(s.puerto)) return s;
  lanzar(s, { headless: true });
  for (let i = 0; i < 15; i++) { await new Promise((r) => setTimeout(r, 1000)); if (viva(s.puerto)) return s; }
  throw new Error(`no pude levantar la sesión '${serv}' en el puerto ${s.puerto}`);
}

export function cerrar(serv) {
  const s = cargar()[serv]; if (!s) return false;
  try { execSync(`pkill -f "remote-debugging-port=${s.puerto}"`); } catch {}
  return true;
}

export function estado() {
  const r = cargar();
  return Object.entries(r).map(([serv, s]) => ({ serv, ...s, viva: viva(s.puerto) }));
}
