export type FetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<{
  ok: boolean;
  status: number;
  text: () => Promise<string>;
}>;

export interface RpcClient {
  getBalance(address: string): Promise<bigint>;
}

export class RpcError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RpcError';
  }
}

export function hexToBigInt(value: unknown): bigint {
  if (typeof value !== 'string' || !/^0x[0-9a-fA-F]+$/.test(value)) {
    throw new RpcError('invalid hex quantity');
  }
  return BigInt(value);
}

export function createRpcClient(
  endpoint: string,
  fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
  timeoutMs = 5000,
): RpcClient {
  let requestId = 0;
  return {
    async getBalance(address: string): Promise<bigint> {
      requestId += 1;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: requestId,
            method: 'eth_getBalance',
            params: [address, 'latest'],
          }),
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new RpcError(`http ${response.status}`);
        }
        const text = await response.text();
        let payload: unknown;
        try {
          payload = JSON.parse(text);
        } catch {
          throw new RpcError('invalid json response');
        }
        if (typeof payload !== 'object' || payload === null) {
          throw new RpcError('invalid rpc envelope');
        }
        const envelope = payload as { error?: { message?: unknown }; result?: unknown };
        if (envelope.error) {
          const detail = typeof envelope.error.message === 'string' ? envelope.error.message : 'rpc error';
          throw new RpcError(detail);
        }
        return hexToBigInt(envelope.result);
      } catch (error) {
        if (error instanceof RpcError) throw error;
        if (error instanceof Error && error.name === 'AbortError') {
          throw new RpcError('rpc timeout');
        }
        throw new RpcError('rpc request failed');
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
