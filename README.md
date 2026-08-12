# wwatch-cli

Poll an EVM address balance over JSON-RPC and write one JSON object per sample or delta. The output is JSONL, so it can be piped into `jq`, saved as an audit trail, or diffed between runs.

## Quick start

```sh
git clone https://github.com/ika-polyakova/wwatch-cli.git
cd wwatch-cli
node --experimental-strip-types src/cli.ts 0x1111111111111111111111111111111111111111 --rpc http://localhost:8545 --interval 2000 --iterations 3
```

The first line is a baseline sample. Later lines contain the balance change since the previous successful poll.

```json
{"type":"sample","address":"0x1111111111111111111111111111111111111111","at":"2025-01-01T00:00:00.000Z","wei":"1000000000000000000","deltaWei":"0","direction":"flat"}
{"type":"delta","address":"0x1111111111111111111111111111111111111111","at":"2025-01-01T00:00:02.000Z","wei":"1005000000000000000","deltaWei":"5000000000000000","direction":"up"}
```

## How it works

- The CLI validates the address and polling options before starting.
- Each poll sends `eth_getBalance` with the `latest` block tag.
- Hex wei is parsed with `BigInt`; no floating point is used for balances.
- The first successful result is a `sample`, later results are `delta` lines.
- RPC failures are written as `error` lines and do not stop the loop.
- `SIGINT` or `SIGTERM` ends an unbounded run after the current wait.

## Options

| Flag | Default | Notes |
| --- | --- | --- |
| `--rpc <url>` | `http://localhost:8545` | JSON-RPC endpoint. |
| `--interval <ms>` | `3000` | Minimum 250 ms between polls. |
| `--iterations <n>` | `0` | `0` runs until a signal; otherwise exits after `n` samples. |
| `--help` | off | Prints usage and exits. |

Exit codes: `0` for a completed run, `2` for invalid arguments.

## Output format

Every line is a standalone JSON object. The fields are stable:

| Field | Meaning |
| --- | --- |
| `type` | `sample`, `delta`, `error`, or `stopped`. |
| `address` | The watched address, lower-case as provided. |
| `at` | ISO timestamp from the local clock. |
| `wei` | Current balance in wei, as a decimal string. |
| `deltaWei` | Signed change since the previous success, as a decimal string. |
| `direction` | `up`, `down`, or `flat`. |
| `message` | Error detail for `error` lines. |

A successful run with a finite iteration count ends with a `stopped` line:

```json
{"type":"stopped","address":"0x1111111111111111111111111111111111111111","samples":3}
```

## Development and tests

Node 22.6 or newer is required. The project has no npm dependencies.

```sh
npm test
npm run check
```

The tests use `node:test` and a fake RPC client, so they do not touch the network. Keep new code erasable TypeScript: no enums, namespaces, decorators, or parameter properties.

## Limitations

This is a watcher, not an indexer. It does not detect chain reorganizations, does not know token balances, and does not retry failed RPC calls beyond the next poll. Use a reliable endpoint if the JSONL stream is part of an audit record.

## License

MIT. See `LICENSE`.
