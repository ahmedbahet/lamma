import { createServer } from 'node:http';
import { bindHost, environment, type Service } from './index';
export function serve(service: Service) {
  const { port } = environment(service);
  return createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET' || req.url !== '/health') {
      res.writeHead(404).end();
      return;
    }
    res
      .writeHead(200, { 'Content-Type': 'application/json' })
      .end(JSON.stringify({ status: 'ok', service }));
  }).listen(port, bindHost());
}
