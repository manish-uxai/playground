import { EventEmitter } from 'node:events';

export type PlaygroundEvent =
  | { type: 'progress'; frameId: string; text: string }
  | { type: 'file-ready'; frameId: string; path: string }
  | { type: 'done'; frameId: string }
  | { type: 'error'; frameId: string; message: string };

export const playgroundEvents = new EventEmitter();
playgroundEvents.setMaxListeners(50);

export function emitEvent(event: PlaygroundEvent): void {
  playgroundEvents.emit('event', event);
}
