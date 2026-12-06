import './ui/styles.css';
import { Game } from './core/Game.js';

const game = new Game();
game.init().catch((e) => {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:0;z-index:99;background:#200;color:#fcc;padding:16px;white-space:pre-wrap">Lỗi khởi động:\n${e?.stack || e}</pre>`);
});
window.__game = game; // phục vụ gỡ lỗi
