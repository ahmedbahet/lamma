/* global __ENV */
import { WebSocket } from 'k6/websockets';
import { setTimeout } from 'k6/timers';
import { Counter } from 'k6/metrics';
const authenticated = new Counter('authenticated_sockets');
export const options = {
  scenarios: {
    sockets: { executor: 'per-vu-iterations', vus: 20, iterations: 1, maxDuration: '100s' },
  },
  thresholds: { authenticated_sockets: ['count==2000'] },
};
export default function () {
  if (!/^ws:\/\/127\.0\.0\.1:\d+$/.test(__ENV.GATEWAY)) throw Error('Loopback only');
  for (let i = 0; i < 100; i++) {
    setTimeout(() => {
      const socket = new WebSocket(__ENV.GATEWAY + '/socket.io/?EIO=4&transport=websocket', null, {
        headers: { Cookie: 'lamma=' + __ENV.TEST_SESSION, Origin: 'http://127.0.0.1:3000' },
      });
      let joined = false;
      socket.addEventListener('message', ({ data }) => {
        if (data.startsWith('0')) socket.send('40');
        if (data === '2') socket.send('3');
        if (!joined && data.startsWith('40{')) {
          joined = true;
          authenticated.add(1);
        }
      });
      setTimeout(() => socket.close(), 45000);
    }, i * 150);
  }
}
