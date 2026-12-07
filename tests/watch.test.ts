import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCli } from '../src/cli.ts';
import { formatEvent, watchBalance } from '../src/watch.ts';
import type { RpcClient } from '../src/rpc.ts';

const ADDRESS = '0x1111111111111111111111111111111111111111';

test('parseCli applies defaults', () => {
  const config = parseCli([ADDRESS]);
  assert.equal(config.help, false);
  if (config.help) return;
  assert.equal(config.rpc, 'http://localhost:8545');
  assert.equal(config.intervalMs, 3000);
  assert.equal(config.iterations, 0);
});

test('parseCli rejects short address', () => {
  assert.throws(() => parseCli(['0xabc']), /20-byte hex/);
});

test('parseCli rejects fast interval', () => {
  assert.throws(() => parseCli([ADDRESS, '--interval', '100']), /interval/);
});

test('parseCli rejects negative iterations', () => {
  assert.throws(() => parseCli([ADDRESS, '--iterations', '-1']), /iterations/);
});

test('formatEvent marks the first value as a sample', () => {
  const line = formatEvent(ADDRESS, 1000n, null, new Date(0));
  const event = JSON.parse(line) as { type: string; deltaWei: string; direction: string };
  assert.equal(event.type, 'sample');
  assert.equal(event.deltaWei, '0');
  assert.equal(event.direction, 'flat');
});

test('watchBalance streams samples and deltas', async () => {
  const values = [1000n, 1500n, 1200n];
  let calls = 0;
  const client: RpcClient = {
    async getBalance(): Promise<bigint> {
      const value = values[calls];
      calls += 1;
      if (value === undefined) throw new Error('unexpected call');
      return value;
    },
  };
  const lines: string[] = [];
  const samples = await watchBalance({
    address: ADDRESS,
    client,
    intervalMs: 1,
    iterations: 3,
    now: () => 0,
    sleep: async () => {},
    write: (line) => lines.push(line),
  });
  assert.equal(samples, 3);
  const events = lines.map((line) => JSON.parse(line) as { type: string; deltaWei: string; direction: string });
  assert.deepEqual(events.map((event) => event.type), ['sample', 'delta', 'delta']);
  assert.deepEqual(events.map((event) => event.deltaWei), ['0', '500', '-300']);
  assert.deepEqual(events.map((event) => event.direction), ['flat', 'up', 'down']);
});

test('watchBalance writes errors and continues', async () => {
  let calls = 0;
  const client: RpcClient = {
    async getBalance(): Promise<bigint> {
      calls += 1;
      if (calls === 1) throw new Error('rpc timeout');
      return 42n;
    },
  };
  const lines: string[] = [];
  const samples = await watchBalance({
    address: ADDRESS,
    client,
    intervalMs: 1,
    iterations: 2,
    sleep: async () => {},
    write: (line) => lines.push(line),
  });
  assert.equal(samples, 1);
  assert.equal(JSON.parse(lines[0]).type, 'error');
  assert.equal(JSON.parse(lines[1]).type, 'sample');
});
