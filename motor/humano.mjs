// CALCO · motor/humano.mjs  (capa de comportamiento humano / anti-detección)
// Que todo parezca un usuario real al operar Chrome.
//
// Lo que ya juega a favor (gratis por arquitectura):
//   · Chrome REAL del sistema (no Chromium) → fingerprint legítimo.
//   · CDP sin --enable-automation → navigator.webdriver = false.
//   · Login real + cookies reales + perfil persistente.
//   · IP residencial real → trust alto.
// Esta capa añade lo que faltaba: cadencia y motricidad humanas.

const rnd = (min, max) => min + Math.random() * (max - min);
export const pausa = (min = 400, max = 1200) => new Promise((r) => setTimeout(r, rnd(min, max)));

// Escribe con ritmo variable, micro-pausas, algún titubeo. No instantáneo (delata bot).
export async function escribirHumano(page, texto) {
  for (const ch of String(texto)) {
    await page.keyboard.type(ch, { delay: rnd(28, 95) });
    if (Math.random() < 0.04) await pausa(180, 520);
  }
}

// Mueve el mouse al elemento con curva natural antes del clic (no teletransporte).
export async function moverYClickear(page, locator) {
  try {
    const box = await locator.boundingBox();
    if (box) {
      const x = box.x + box.width * rnd(0.3, 0.7);
      const y = box.y + box.height * rnd(0.3, 0.7);
      await page.mouse.move(x, y, { steps: Math.round(rnd(6, 18)) });
      await pausa(80, 240);
      await page.mouse.click(x, y);
      return true;
    }
  } catch {}
  return false;
}

// Limpia señales residuales de automatización.
export async function blindar(page) {
  try {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => false });
    });
  } catch {}
}

// Throttle de sesión: evita ráfagas que delatan bots.
export class Cadencia {
  constructor({ maxPorMinuto = 12, pausaLote = [4000, 9000], cadaLote = 6 } = {}) {
    this.maxPorMinuto = maxPorMinuto; this.pausaLote = pausaLote; this.cadaLote = cadaLote;
    this.n = 0; this.t0 = Date.now();
  }
  async tick() {
    this.n++;
    if (this.n % this.cadaLote === 0) await pausa(this.pausaLote[0], this.pausaLote[1]);
    const transcurrido = Date.now() - this.t0;
    const minEsperado = (this.n / this.maxPorMinuto) * 60000;
    if (transcurrido < minEsperado) await new Promise((r) => setTimeout(r, minEsperado - transcurrido));
  }
}
