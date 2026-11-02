import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// #region agent log
try {
  fs.mkdirSync(path.join(__dirname, '.cursor'), { recursive: true });
  let tailwindResolved = null;
  let tailwindErr = null;
  try {
    tailwindResolved = require.resolve('tailwindcss');
  } catch (e) {
    tailwindErr = String(e?.message || e);
  }
  fs.appendFileSync(
    path.join(__dirname, '.cursor', 'debug-fbb9ca.log'),
    `${JSON.stringify({
      sessionId: 'fbb9ca',
      runId: 'post-fix',
      hypothesisId: 'H4',
      location: 'postcss.config.mjs:load',
      message: 'tailwind resolve from postcss config directory',
      data: {
        cwd: process.cwd(),
        postcssConfigDir: __dirname,
        tailwindResolved,
        tailwindErr,
      },
      timestamp: Date.now(),
    })}\n`
  );
} catch {
  // ignore
}
// #endregion

const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
