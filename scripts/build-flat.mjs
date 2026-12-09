// Builds the site into ./site with every file at the top level (index.html + .js + .css).
import { build } from 'vite';
process.env.PW_FLAT = '1';
process.env.PW_OUT = 'site';
await build({ configFile: new URL('../vite.config.js', import.meta.url).pathname, logLevel: 'info' });
