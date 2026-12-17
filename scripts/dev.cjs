// One development server per checkout. Concurrent Next instances corrupt manifests.
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const lock = path.join(root, '.dev-server.lock');
try {
  if (fs.existsSync(lock)) {
    const pid = Number(fs.readFileSync(lock, 'utf8'));
    let alive = false;
    if (Number.isInteger(pid) && pid > 0) {
      try { process.kill(pid, 0); alive = true; } catch (error) { if (error.code !== 'ESRCH') alive = true; }
    }
    if (alive) throw new Error('A development server is already running for this project. Stop it before restarting.');
    fs.unlinkSync(lock);
  }
  fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
} catch (error) { console.error(error.message); process.exit(1); }
function unlock() { try { if (fs.readFileSync(lock, 'utf8') === String(process.pid)) fs.unlinkSync(lock); } catch {} }
process.on('exit', unlock);
const args = process.argv.slice(2);
const portFlag = args.findIndex(arg => arg === '--port' || arg === '-p');
const port = Number(portFlag >= 0 ? args[portFlag + 1] : process.env.PORT || 3000);
const httpsOn = process.env.HTTPS !== '0' && !args.includes('--no-https');
const protocol = httpsOn ? 'https' : 'http';
const probe = net.createServer();
probe.once('error', () => { console.error(`Port ${port} is already in use. Stop the existing server before running npm run dev.`); process.exitCode = 1; });
probe.listen(port, () => probe.close(() => {
  const nextArgs = ['dev', '--port', String(port)];
  if (httpsOn) nextArgs.push('--experimental-https');
  const passthrough = args.filter(arg => arg !== '--no-https' && arg !== '--experimental-https');
  const child = spawn(process.execPath, [require.resolve('next/dist/bin/next'), ...nextArgs, ...passthrough], { cwd: root, stdio: 'inherit' });
  let bots = null;
  let stopped = false;

  const stopAll = (signal = 'SIGTERM') => {
    stopped = true;
    if (bots && !bots.killed) { try { bots.kill(signal); } catch {} }
    if (!child.killed) { try { child.kill(signal); } catch {} }
  };

  if (process.env.NO_BOTS !== '1') {
    const waitAndStartBots = () => {
      if (stopped) return;
      const sock = net.connect(port, '127.0.0.1');
      sock.once('connect', () => {
        sock.destroy();
        if (stopped) return;
        const tsxCli = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
        console.log('[bots] starting live bots');
        bots = spawn(
          process.execPath,
          [tsxCli, '--env-file=.env', path.join(root, 'scripts', 'live-bots.ts')],
          {
            cwd: root,
            stdio: 'inherit',
            env: {
              ...process.env,
              BASE_URL: process.env.BASE_URL || `${protocol}://localhost:${port}`,
              ...(httpsOn ? { NODE_TLS_REJECT_UNAUTHORIZED: '0' } : {}),
            },
          },
        );
        bots.on('error', error => console.error('[bots]', error.message));
        bots.on('exit', (code, signal) => {
          if (stopped || signal) return;
          console.error(`[bots] exited (${code ?? 'unknown'}). Starting them again.`);
          bots = null;
          setTimeout(waitAndStartBots, 2000);
        });
      });
      sock.once('error', () => {
        sock.destroy();
        if (!stopped) setTimeout(waitAndStartBots, 1000);
      });
    };
    setTimeout(waitAndStartBots, 1500);
  }

  child.on('error', error => { console.error(error.message); stopAll(); process.exitCode = 1; });
  child.on('exit', code => { stopAll(); process.exitCode = code ?? 0; });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stopAll(signal));
}));
