```
  ██████╗  █████╗ ██╗      ██████╗ ██████╗
 ██╔════╝ ██╔══██╗██║     ██╔════╝██╔═══██╗
 ██║      ███████║██║     ██║     ██║   ██║
 ██║      ██╔══██║██║     ██║     ██║   ██║
 ╚██████╗ ██║  ██║███████╗╚██████╗╚██████╔╝
  ╚═════╝ ╚═╝  ╚═╝╚══════╝ ╚═════╝ ╚═════╝
```

> **cualquier página web → menú de texto → acción** · sin API · con Chrome real

```
  WEB CRUDA                          CALCO
  ─────────────────────              ──────────────────────────────
  <div class="MuiBox css-1a2b">      # Resultados de búsqueda
    <button aria-label="Buscar"       @ https://sitio.com/search
      class="MuiButtonBase-r...">
      <svg viewBox="0 0 24 24">       [1] input:text "Buscar..."
        <path d="M15.5 14h-.79l...">  [2] button "Buscar"
      </svg>                          [5] link "Resultado 1"
    </button>                         [6] link "Resultado 2"
    ... 226.000 tokens de HTML ...    [7] link "Siguiente página"

                                      — 7 elementos · ~48 tokens —
```

---

## Qué es Calco

Calco es un motor de automatización web que traduce el DOM de cualquier página a un **menú de texto compacto** (~99% menos tokens que el HTML crudo), y te da comandos simples para operar esa página:

- `click(7)` — clic en el elemento 7
- `type(2, "zapatillas")` — escribe en el input 2
- `read(15)` — extrae el texto del elemento 15

Usa **Chrome real del sistema** (no Chromium), lo que lo hace indistinguible de un usuario humano.

### Para qué sirve
- Scraping de sitios que bloquean bots
- Extraer datos de apps React/Vue/Angular sin API
- Automatizar tareas repetitivas en servicios web
- Operar servicios SaaS que no tienen API pública
- Grabar secuencias y repetirlas sin costo (0 tokens de IA)

---

## Requisitos

- **macOS** con **Google Chrome** instalado (la ruta hardcodeada es `/Applications/Google Chrome.app`)
- **Node.js 18+**
- `npm install` para instalar Playwright (solo la librería, no descarga Chromium — usa el Chrome del sistema)

> **Linux/Windows:** cambia la constante `CHROME` en `motor/sesiones.mjs` a la ruta de Chrome en tu sistema.

---

## Instalación

```bash
git clone https://github.com/kuraiofm-cmyk/calco
cd calco
npm install
```

Verifica que funciona:

```bash
node motor/web.mjs ver "https://news.ycombinator.com"
```

Deberías ver algo como:

```
# Hacker News
@ https://news.ycombinator.com/

[1] link "Hacker News"
[2] link "new"
[3] link "past"
...
— 47 elementos —
```

### Alias global (opcional)

Para escribir `calco ver ...` en vez de `node motor/web.mjs ver ...`:

```bash
# Agrega esto a tu ~/.zshrc o ~/.bashrc
alias calco="node /ruta/a/calco/motor/web.mjs"
```

---

## Comandos

### `ver` — ver el menú de una página

```bash
node motor/web.mjs ver "https://ejemplo.com"
node motor/web.mjs ver --cdp 9334          # sobre Chrome ya abierto
node motor/web.mjs ver mitienda            # sesión guardada (ver sección Sesiones)
```

Imprime el menú de texto con todos los elementos interactivos numerados.

---

### `hacer` — ejecutar una acción

```bash
node motor/web.mjs hacer "click(7)"
node motor/web.mjs hacer "type(3, 'texto a escribir')"
node motor/web.mjs hacer "key('Enter')"
node motor/web.mjs hacer "scroll('down')"
node motor/web.mjs hacer "goto('https://pagina2.com')"
node motor/web.mjs hacer "read(15)"         # extrae el texto del elemento 15
```

Con sesión guardada:

```bash
node motor/web.mjs hacer "click(7)" --en mitienda
```

Para acciones irreversibles (publicar, eliminar), agrega `--operar`:

```bash
node motor/web.mjs hacer "click(7)" --operar --en mitienda
```

---

### `shot` — screenshot rápido

```bash
node motor/web.mjs shot "https://ejemplo.com"
node motor/web.mjs shot "https://ejemplo.com" --out captura.png
node motor/web.mjs shot "https://ejemplo.com" --full     # página completa
```

Útil para verificar visualmente qué está viendo el motor.

---

### `diag` — diagnóstico completo

```bash
node motor/web.mjs diag "https://ejemplo.com"
```

Devuelve JSON con todos los elementos interactivos, headings y la URL actual. Útil para depurar.

---

### `mirar` — foto + paleta de diseño

```bash
node motor/web.mjs mirar "https://ejemplo.com"
node motor/web.mjs mirar "https://ejemplo.com" 7     # enfoca el elemento 7
```

Devuelve JSON con la foto, la paleta de colores hex y las tipografías de la página.

---

## Comandos de interacción

| Comando | Descripción |
|---------|-------------|
| `click(N)` | Clic en el elemento N |
| `type(N, "texto")` | Escribe en input/textarea/contenteditable N |
| `select(N, "Opción")` | Elige una opción en un `<select>` |
| `key("Enter")` | Pulsa una tecla (Enter, Escape, Tab, ArrowDown...) |
| `scroll("down")` | Scroll hacia abajo |
| `scroll("up")` | Scroll hacia arriba |
| `scroll(N)` | Lleva el elemento N a la vista |
| `goto("https://...")` | Navega a otra URL |
| `read(N)` | Extrae el texto del elemento N |
| `upload(N, "/ruta/archivo")` | Sube un archivo (captura el file picker nativo) |
| `wait(1500)` | Espera N milisegundos |

---

## Sesiones persistentes

El sistema de sesiones guarda el login de Chrome en disco. Lo haces una vez, queda guardado para siempre.

### Primera vez: login manual

```bash
# Abre Chrome con ventana visible para que inicies sesión a mano
node motor/web.mjs sesion abrir amazon "https://amazon.com/signin"
# → Se abre Chrome. Haces login normalmente. Cierras la ventana cuando termines.
```

### Desde ahí en adelante: headless automático

```bash
# Ver la página logueado (sin abrir ventana)
node motor/web.mjs ver amazon

# Ejecutar acciones logueado
node motor/web.mjs hacer "click(5)" --en amazon
```

### Gestión de sesiones

```bash
node motor/web.mjs sesion estado          # ver qué sesiones existen y cuáles están vivas
node motor/web.mjs sesion arrancar amazon # levantar sesión en background
node motor/web.mjs sesion cerrar amazon   # apagar Chrome (login persiste en disco)
```

---

## Playbooks: grabar y repetir

Los playbooks graban una secuencia de acciones y la repiten después sin usar IA.

### Ejemplo: buscar en un sitio

```javascript
// script-grabar.mjs
import { Navegador } from './motor/navegador.mjs';

const nav = await Navegador.abrir({ url: 'https://sitio.com' });

// Grabar la secuencia
await nav.ver();
await nav.hacer('click(3)', 'abrir buscador');
await nav.hacer('type(4, "{{query}}")', 'escribir búsqueda');  // {{query}} = parámetro
await nav.hacer('key("Enter")', 'ejecutar búsqueda');

// Guardar el playbook
nav.guardarPlaybook('busqueda', { meta: 'busca en el sitio' });
await nav.cerrar();
```

### Repetir sin IA

```bash
# Repite la búsqueda con query diferente, 0 tokens
node motor/web.mjs reproducir busqueda --query="zapatillas"
node motor/web.mjs reproducir busqueda --query="camisetas"
```

### Ver playbooks guardados

```bash
node motor/web.mjs playbooks
# · busqueda  —  busca en el sitio  (3 pasos)
```

---

## Scraping: ejemplo completo

```javascript
// scraping-ejemplo.mjs
import { Navegador } from './motor/navegador.mjs';

const nav = await Navegador.abrir({
  url: 'https://sitio.com/productos',
  ligero: true,   // bloquea imágenes/fuentes → más rápido
});

// 1. Ver qué hay
console.log(await nav.ver());
/*
  [1] input "Buscar producto"
  [2] button "Buscar"
  [5] link "Zapatillas Nike"
  [6] link "Zapatillas Adidas"
  ...
*/

// 2. Buscar
await nav.hacer('type(1, "zapatillas")');
await nav.hacer('key("Enter")');

// 3. Ver resultados
const menu = await nav.ver();
console.log(menu);

// 4. Extraer datos de los resultados
const resultado1 = await nav.hacer('read(5)');
console.log(resultado1.valor);  // "Zapatillas Nike Air Max - $150.000"

// 5. Entrar al primer resultado
await nav.hacer('click(5)');
await nav.ver();

// 6. Extraer el precio
const precio = await nav.hacer('read(12)');
console.log(precio.valor);

await nav.cerrar();
```

---

## Antidetección

Calco usa Chrome real del sistema (no Chromium), lo que lo hace prácticamente indistinguible de un usuario real:

```
  Lo que detectan los anti-bots          Calco
  ──────────────────────────────         ──────────────────────────────
  navigator.webdriver = true             navigator.webdriver = false
  Chromium fingerprint (canvas, GL)      Chrome real del sistema
  Cuenta fría / sin historial            Perfil persistente con cookies
  Clics instantáneos (x,y fijo)          Curva de mouse + punto aleatorio
  Escritura instantánea (1 carácter)     Ritmo variable 28-95ms + titubeos
  Ráfagas de peticiones                  Throttle configurable (max N/min)
```

---

## Estructura del proyecto

```
calco/
├── motor/
│   ├── espejo.mjs      → DOM → menú de texto (el corazón)
│   ├── ejecutor.mjs    → ejecuta comandos sobre los elementos
│   ├── humano.mjs      → comportamiento humano (mouse, teclado, cadencia)
│   ├── sesiones.mjs    → login persistente por servicio
│   ├── navegador.mjs   → orquesta todo (ver/hacer/mirar/playbooks)
│   └── web.mjs         → CLI (punto de entrada)
├── playbooks/          → secuencias grabadas (creada al usar)
├── out/shots/          → screenshots (creada al usar)
├── package.json
└── README.md
```

---

## Troubleshooting

### `debugPkg is not a function` al arrancar

Playwright se corrompió. Fix en 1 minuto:

```bash
rm -rf node_modules package-lock.json
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install playwright@1.61.1
```

### Chrome no abre (macOS)

Verifica que Chrome esté en `/Applications/Google Chrome.app`. Si lo tienes en otro lado, cambia la constante `CHROME` en `motor/sesiones.mjs`.

### La sesión no arranca (Linux/Windows)

Cambia la constante `CHROME` en `motor/sesiones.mjs` a la ruta de Chrome en tu sistema:

```javascript
// Linux
const CHROME = '/usr/bin/google-chrome';
// Windows
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
```

---

## Licencia

MIT © Sebastian Agudelo Vergara

Libre para usar, modificar y distribuir. Credito apreciado pero no requerido.
