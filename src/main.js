import './ui/styles.css';
import { Game } from './core/Game.js';

window.__PW_STARTED = true;
document.getElementById('pw-start-notice')?.remove();

const canvas = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-root');
const params = new URLSearchParams(window.location.search);

function showFatal(error) {
  console.error('[PIXEL WILD] fatal', error);
  const noWebGL = error && error.message === 'WEBGL_UNAVAILABLE';
  const title = noWebGL ? 'WebGL 2 is not available' : 'The game could not start';
  const message = noWebGL
    ? 'This browser or device does not support WebGL 2, which PIXEL WILD needs. Try an up-to-date Chrome, Edge or Firefox, and make sure hardware acceleration is enabled.'
    : `Something went wrong while starting: ${error?.message ?? error}`;
  uiRoot.innerHTML = '';
  const screen = document.createElement('div');
  screen.className = 'screen fatal';
  const card = document.createElement('div');
  card.className = 'menu-card compact';
  const h2 = document.createElement('h2');
  h2.className = 'screen-title';
  h2.textContent = title;
  const p = document.createElement('p');
  p.textContent = message;
  card.append(h2, p);
  screen.append(card);
  uiRoot.append(screen);
}

const game = new Game({
  canvas,
  uiRoot,
  debug: params.has('debug'),
  // ?nolock lets automated browsers (which cannot capture the pointer) drive the mouse.
  requireLock: !params.has('nolock'),
});

game.init().catch(showFatal);
