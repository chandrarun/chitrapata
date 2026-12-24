import { create } from 'zustand';

type ServerStatusState = {
  /** Number of API reads currently taking unusually long (e.g. the host waking from sleep). */
  slowRequests: number;
};

export const useServerStatusStore = create<ServerStatusState>(() => ({ slowRequests: 0 }));

export function markSlowRequest(delta: 1 | -1): void {
  useServerStatusStore.setState((s) => ({ slowRequests: Math.max(0, s.slowRequests + delta) }));
}
