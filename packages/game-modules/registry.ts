import type { GameModule } from '@lamma/game-engine';
export type Module = GameModule<unknown, unknown, unknown>;
// Only explicit server imports can register a playable version.
const modules = new Map<string, Module>();
export function register(game: Module) {
  const key = JSON.stringify([game.id, game.version]);
  if (modules.has(key)) throw Error('CONFLICT');
  modules.set(key, game);
}
export function resolveGame(id: string, version: string) {
  const game = modules.get(JSON.stringify([id, version]));
  if (!game) throw Error('UNAVAILABLE');
  return game;
}
