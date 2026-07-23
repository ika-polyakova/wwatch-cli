#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { createRpcClient } from './rpc.ts';
import { watchBalance } from './watch.ts';

const HELP = `wwatch - watch an EVM address balance

Usage:
  wwatch <address> --rpc <url> [options]

Options:
  --rpc <url>         JSON-RPC endpoint (default http://localhost:8545)
  --interval <ms>     Poll interval in milliseconds (default 3000)
  --iterations <n>    Number of samples before exit; 0 means until a signal (default 0)
  --help              Show this help
`;

export type CliConfig =
  | { help: true }
  | { help: false; address: string; rpc: string; intervalMs: number; iterations: number };

export function parseCli(argv: string[]): CliConfig {
  const parsed = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      rpc: { type: 'string', default: 'http://localhost:8545' },
      interval: { type: 'string', default: '3000' },
      iterations: { type: 'string', default: '0' },
      help: { type: 'boolean', default: false },
    },
  });
  if (parsed.values.help) return { help: true };
  const address = parsed.positionals[0];
  if (!address) throw new Error('missing address');
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) {
    throw new Error('address must be 0x-prefixed 20-byte hex');
  }
  const intervalMs = Number(parsed.values.interval);
  const iterations = Number(parsed.values.iterations);
  if (!Number.isInteger(intervalMs) || intervalMs < 250) {
    throw new Error('interval must be an integer >= 250');
  }
  if (!Number.isInteger(iterations) || iterations < 0) {
    throw new Error('iterations must be an integer >= 0');
  }
  return { help: false, address, rpc: parsed.values.rpc, intervalMs, iterations };
}

async function main(argv: string[]): Promise<number> {
  let config: CliConfig;
  try {
    config = parseCli(argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'invalid arguments';
    console.error(`wwatch: ${message}`);
    return 2;
  }
  if (config.help) {
    process.stdout.write(HELP);
    return 0;
  }
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  const client = createRpcClient(config.rpc);
  const iterations = config.iterations === 0 ? Number.POSITIVE_INFINITY : config.iterations;
  const samples = await watchBalance({
    address: config.address,
    client,
    intervalMs: config.intervalMs,
    iterations,
    signal: controller.signal,
  });
  console.log(JSON.stringify({ type: 'stopped', address: config.address, samples }));
  return 0;
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  main(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : 'unexpected failure';
      console.error(`wwatch: ${message}`);
      process.exitCode = 1;
    });
}
