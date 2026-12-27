/* global setTimeout */
import http from 'k6/http';
import exec from 'k6/execution';
import { WebSocket } from 'k6/websockets';
import { Counter, Trend } from 'k6/metrics';
import { check } from 'k6';
const input = /* synthetic */ null;
if (!input || !/^http:\/\/127\.0\.0\.1:\d+$/.test(input.base) || !Number.isInteger(input.port))
  throw Error('Use the disposable runner');
const { base, full, users, chats, roomIds, port } = input;
const connected = new Counter('connected');
const apiTime = new Trend('api_ms', true);
const chatTime = new Trend('chat_ms', true);
const roomTime = new Trend('game_ms', true);
const group = full ? 300 : 10;
export const options = {
  maxRedirects: 0,
  discardResponseBodies: true,
  systemTags: ['status', 'method', 'name', 'scenario'],
  scenarios: {
    sockets: {
      executor: 'per-vu-iterations',
      exec: 'sockets',
      vus: users.length / group,
      iterations: 1,
      maxDuration: '100s',
    },
    api: {
      executor: 'shared-iterations',
      exec: 'api',
      vus: full ? 6 : 2,
      iterations: users.length,
      maxDuration: '100s',
    },
    games: {
      executor: 'shared-iterations',
      exec: 'games',
      vus: full ? 4 : 2,
      iterations: roomIds.length * 4,
      maxDuration: '100s',
    },
    chat: {
      executor: 'constant-arrival-rate',
      exec: 'chat',
      rate: 6,
      timeUnit: '1s',
      duration: full ? '60s' : '5s',
      preAllocatedVUs: 3,
      maxVUs: 8,
    },
  },
  thresholds: {
    api_ms: ['p(95)<300'],
    chat_ms: ['p(95)<500'],
    checks: ['rate==1'],
    connected: ['count==' + users.length],
    dropped_iterations: ['count==0'],
  },
};
function headers(i) {
  return {
    Cookie: 'lamma=' + users[i][0],
    Origin: 'http://127.0.0.1:3000',
    'x-csrf-token': users[i][1],
    'Content-Type': 'application/json',
  };
}
function send(i, path, body, name, trend) {
  const params = { headers: headers(i), tags: { name }, timeout: '10s' };
  const url = base + '/api/v1/' + path;
  const r = body ? http.post(url, JSON.stringify(body), params) : http.get(url, params);
  trend.add(r.timings.duration);
  check(r, { [name]: (result) => result.status === 200 });
}
export function api() {
  send(exec.scenario.iterationInTest, 'auth/sessions', null, 'sessions', apiTime);
}
export function games() {
  const i = exec.scenario.iterationInTest;
  send(
    i,
    'rooms/' + roomIds[Math.floor(i / 4)],
    { op: 'ready', ready: true },
    'room ready',
    roomTime,
  );
}
export function chat() {
  const i = exec.scenario.iterationInTest;
  const j = i % chats.length;
  send(
    j * 2,
    'chats/' + chats[j] + '/messages',
    { clientId: input.ids[i], text: 'Synthetic' },
    'chat ack',
    chatTime,
  );
}
export function sockets() {
  const offset = exec.scenario.iterationInTest * group;
  for (let j = 0; j < group; j++)
    setTimeout(
      () => {
        const socket = new WebSocket(
          'ws://127.0.0.1:' + port + '/socket.io/?EIO=4&transport=websocket',
          [],
          { headers: headers(offset + j) },
        );
        let authenticated = false;
        socket.addEventListener('message', (e) => {
          if (e.data.startsWith('0')) socket.send('40');
          if (e.data === '2') socket.send('3');
          if (e.data.startsWith('40') && !authenticated) {
            authenticated = true;
            connected.add(1);
          }
        });
        setTimeout(
          () => {
            check(socket, { 'socket held': (s) => authenticated && s.readyState === 1 });
            socket.close();
          },
          full ? 45000 : 4000,
        );
      },
      j * (full ? 80 : 35),
    );
}
