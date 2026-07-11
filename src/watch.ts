import type { RpcClient } from './rpc.ts';

export interface WatchOptions {
  address: string;
  client: RpcClient;
  intervalMs: number;
  iterations: number;
  signal?: AbortSignal;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  write?: (line: string) => void;
}

export interface BalanceEvent {
  type: 'sample' | 'delta';
  address: string;
  at: string;
  wei: string;
  deltaWei: string;
  direction: 'up' | 'down' | 'flat';
}

export function formatEvent(
  address: string,
  wei: bigint,
  previous: bigint | null,
  timestamp: Date,
): string {
  const delta = previous === null ? 0n : wei - previous;
  const direction = delta > 0n ? 'up' : delta < 0n ? 'down' : 'flat';
  const event: BalanceEvent = {
    type: previous === null ? 'sample' : 'delta',
    address,
    at: timestamp.toISOString(),
    wei: wei.toString(),
    deltaWei: delta.toString(),
    direction,
  };
  return JSON.stringify(event);
}

export async function watchBalance(options: WatchOptions): Promise<number> {
  const write = options.write ?? ((line: string) => console.log(line));
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const now = options.now ?? (() => Date.now());
  let previous: bigint | null = null;
  let samples = 0;
  let index = 0;

  while (!options.signal?.aborted && index < options.iterations) {
    try {
      const wei = await options.client.getBalance(options.address);
      write(formatEvent(options.address, wei, previous, new Date(now())));
      previous = wei;
      samples += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      write(JSON.stringify({ type: 'error', address: options.address, at: new Date(now()).toISOString(), message }));
    }
    index += 1;
    if (index < options.iterations && !options.signal?.aborted) {
      await sleep(options.intervalMs);
    }
  }
  return samples;
}
