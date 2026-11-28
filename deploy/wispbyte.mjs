// Inicializador para hospedagens de bot sem Docker (Wispbyte, Daki, Bot-Hosting.net e parecidas).
// Nesses painéis não dá para instalar o FFmpeg pelo sistema, então ele vem pelo npm
// (pacotes ffmpeg-static e ffprobe-static). Se não estiverem instalados, este arquivo instala sozinho.
// Arquivo principal no painel: deploy/wispbyte.mjs
import { spawnSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(ROOT, 'package.json'));
const PACOTES = ['ffmpeg-static@5', 'ffprobe-static@3'];

function caminhos() {
  try {
    return { ffmpeg: require('ffmpeg-static'), ffprobe: require('ffprobe-static').path };
  } catch {
    return undefined;
  }
}

function npm(args) {
  console.log(`[hospedagem] npm ${args.join(' ')}`);
  const r = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
  return r.status === 0;
}

// Dependências do bot (caso o painel não tenha rodado o npm install).
try { require.resolve('@whiskeysockets/baileys'); } catch { npm(['install', '--omit=dev', '--no-audit', '--no-fund']); }

let bin = caminhos();
if (!bin) {
  npm(['install', '--no-save', '--no-audit', '--no-fund', ...PACOTES]);
  bin = caminhos();
}
if (!bin) {
  console.error('[hospedagem] Não consegui instalar o FFmpeg pelo npm. Veja as mensagens acima.');
  process.exit(1);
}

const env = {
  ...process.env,
  FFMPEG_PATH: process.env.FFMPEG_PATH || bin.ffmpeg,
  FFPROBE_PATH: process.env.FFPROBE_PATH || bin.ffprobe,
  AUTO_UPDATE: process.env.AUTO_UPDATE || 'false',
  MAX_PARALLEL: process.env.MAX_PARALLEL || '1',
  NO_COLOR: process.env.NO_COLOR || '1',
};
console.log(`[hospedagem] FFmpeg: ${env.FFMPEG_PATH}`);

const bot = spawn(process.execPath, [join(ROOT, 'scripts', 'iniciar-bot.mjs')], { cwd: ROOT, stdio: 'inherit', env });
bot.on('exit', code => process.exit(code ?? 1));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => bot.kill(signal));
