import { createRequire } from 'node:module';
import { bindHost, environment } from '../packages/config/src/index';
const [service, mode] = process.argv.slice(2);
if ((service !== 'web' && service !== 'admin') || (mode !== 'dev' && mode !== 'start'))
  throw new Error('Invalid Next.js command');
if (mode === 'start') Object.assign(process.env, { NODE_ENV: 'production' });
const { port } = environment(service);
const requireApp = createRequire(process.cwd() + '/package.json');
const cli = requireApp.resolve('next/dist/bin/next');
process.argv = [
  process.execPath,
  cli,
  mode,
  '--hostname',
  bindHost(),
  '--port',
  String(port),
  ...(mode === 'dev' ? ['--webpack'] : []),
];
// Next forwards execArgv as NODE_OPTIONS to its own server. The wrapper already loaded the environment.
process.execArgv = [];
requireApp(cli);
