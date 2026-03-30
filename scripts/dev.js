const esbuild = require('esbuild');
const { spawn } = require('child_process');
const path = require('path');

async function main() {
  const ctx = await esbuild.context({
    entryPoints: [path.join(__dirname, '..', 'renderer', 'renderer.js')],
    bundle: true,
    outfile: path.join(__dirname, '..', 'renderer', 'renderer.bundle.js'),
    platform: 'browser',
    format: 'iife',
    target: 'chrome120',
    logLevel: 'info',
  });

  await ctx.watch();
  console.log('esbuild watching for changes...');

  const electronPath = path.join(__dirname, '..', 'node_modules', '.bin', 'electron');
  const child = spawn(electronPath, [path.join(__dirname, '..'), ...process.argv.slice(2)], {
    stdio: 'inherit',
  });

  child.on('close', () => {
    ctx.dispose();
    process.exit(0);
  });
}

main();
