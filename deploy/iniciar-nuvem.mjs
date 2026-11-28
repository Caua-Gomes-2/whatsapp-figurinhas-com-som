// Inicializador para hospedagens de bot sem Docker (Wispbyte, Daki, Bot-Hosting.net e parecidas).
// Nesses painéis não dá para instalar o FFmpeg pelo sistema, então ele vem pelo npm
// (pacotes ffmpeg-static e ffprobe-static), numa pasta separada (.ffmpeg) para o "npm install"
// do painel não apagar a cada reinício. Se faltar algo, este arquivo instala sozinho.
// Arquivo principal no painel: deploy/iniciar-nuvem.mjs
import { spawnSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, chmodSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FF_DIR = join(ROOT, '.ffmpeg');
const PACOTES = ['ffmpeg-static@5', 'ffprobe-static@3'];

function run(cmd, args, cwd) {
  console.log(`[hospedagem] ${cmd} ${args.join(' ')}`);
  return spawnSync(cmd, args, { cwd, stdio: 'inherit' }).status === 0;
}

function caminhos() {
  try {
    const req = createRequire(join(FF_DIR, 'package.json'));
    const ffmpeg = req('ffmpeg-static');
    const ffprobe = req('ffprobe-static').path;
    return { ffmpeg, ffprobe, ffmpegDir: dirname(req.resolve('ffmpeg-static/package.json')) };
  } catch {
    return undefined;
  }
}

// Dependências do bot (caso o painel não tenha rodado o npm install).
if (!existsSync(join(ROOT, 'node_modules', '@whiskeysockets', 'baileys')))
  run('npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], ROOT);

// FFmpeg e ffprobe numa pasta própria.
mkdirSync(FF_DIR, { recursive: true });
if (!existsSync(join(FF_DIR, 'package.json')))
  writeFileSync(join(FF_DIR, 'package.json'), JSON.stringify({ name: 'ffmpeg-bin', private: true }, null, 2));
let bin = caminhos();
if (!bin) {
  run('npm', ['install', '--no-audit', '--no-fund', ...PACOTES], FF_DIR);
  bin = caminhos();
}
// O npm novo bloqueia scripts de instalação; o ffmpeg-static baixa o binário num script, então rodamos à mão.
if (bin && !existsSync(bin.ffmpeg)) {
  run(process.execPath, ['install.js'], bin.ffmpegDir);
}
if (!bin || !existsSync(bin.ffmpeg) || !existsSync(bin.ffprobe)) {
  console.error('[hospedagem] Não consegui instalar o FFmpeg. Veja as mensagens acima.');
  process.exit(1);
}
for (const file of [bin.ffmpeg, bin.ffprobe]) { try { chmodSync(file, 0o755); } catch { /* ignora */ } }

const env = {
  ...process.env,
  FFMPEG_PATH: process.env.FFMPEG_PATH || bin.ffmpeg,
  FFPROBE_PATH: process.env.FFPROBE_PATH || bin.ffprobe,
  AUTO_UPDATE: process.env.AUTO_UPDATE_BOT || 'false',
  MAX_PARALLEL: process.env.MAX_PARALLEL || '1',
  NO_COLOR: process.env.NO_COLOR || '1',
};
console.log(`[hospedagem] FFmpeg: ${env.FFMPEG_PATH}`);

// Hospedagem grátis tem pouca memória (512 MB). Prende o bot (e o FFmpeg que ele abre) a 1 núcleo:
// assim o bot converte uma coisa por vez e o FFmpeg usa 1 thread, sem estourar a memória.
const UM_NUCLEO = process.env.UM_NUCLEO !== 'false' && spawnSync('taskset', ['-c', '0', 'true']).status === 0;
console.log(`[hospedagem] ${UM_NUCLEO ? 'usando 1 núcleo (taskset)' : 'taskset indisponível, usando todos os núcleos'}`);
const [cmd, args] = UM_NUCLEO
  ? ['taskset', ['-c', '0', process.execPath, join(ROOT, 'scripts', 'iniciar-bot.mjs')]]
  : [process.execPath, [join(ROOT, 'scripts', 'iniciar-bot.mjs')]];
const bot = spawn(cmd, args, { cwd: ROOT, stdio: 'inherit', env });
bot.on('exit', code => process.exit(code ?? 1));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => bot.kill(signal));
