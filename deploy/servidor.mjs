// Inicializador para hospedagem na nuvem (Koyeb, Render, Fly.io, Docker...).
// - Abre uma porta HTTP pública (variável PORT, padrão 8000) para a hospedagem saber que o bot está vivo.
// - Em /<QR_SENHA> mostra a página do QR de vinculação (repassa para a página interna do bot).
//   Sem QR_SENHA definida, a página do QR fica desligada e o QR aparece só nos logs.
// - Em qualquer outro endereço responde "ok" (serve para o ping que mantém o bot acordado).
// - Liga o bot com o inicializador normal (scripts/iniciar-bot.mjs) e encerra junto com ele.
import { createServer, request } from 'node:http';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8000);
const QR_PORT = Number(process.env.QR_PORT || 3999);
const SENHA = (process.env.QR_SENHA || '').trim();

function proxyToQr(req, res, path) {
  const upstream = request({ host: '127.0.0.1', port: QR_PORT, path, method: 'GET', timeout: 5000 }, up => {
    if (path !== '/') { res.writeHead(up.statusCode || 200, up.headers); up.pipe(res); return; }
    // A página interna busca "/estado"; aqui ele fica atrás da senha.
    let body = '';
    up.setEncoding('utf8');
    up.on('data', chunk => { body += chunk; });
    up.on('end', () => {
      res.writeHead(up.statusCode || 200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(body.replaceAll("'/estado'", `'/${SENHA}/estado'`));
    });
  });
  upstream.on('error', () => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end('<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="5">' +
      '<body style="font:18px system-ui;text-align:center;padding:40px">' +
      '<p>✅ O bot já está conectado (ou ainda está ligando).</p>' +
      '<p><small>Se precisar de QR novo, esta página atualiza sozinha a cada 5 segundos.</small></p></body>');
  });
  upstream.on('timeout', () => upstream.destroy());
  upstream.end();
}

const server = createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://x');
  if (SENHA && url.pathname === `/${SENHA}`) return proxyToQr(req, res, '/');
  if (SENHA && url.pathname === `/${SENHA}/estado`) return proxyToQr(req, res, '/estado');
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
  res.end('ok');
});
server.listen(PORT, '0.0.0.0', () => console.log(`[nuvem] porta ${PORT} aberta${SENHA ? ' · página do QR em /<QR_SENHA>' : ''}`));

const bot = spawn(process.execPath, [join(ROOT, 'scripts', 'iniciar-bot.mjs')], { cwd: ROOT, stdio: 'inherit', env: process.env });
bot.on('exit', code => { server.close(); process.exit(code ?? 1); });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => bot.kill(signal));
