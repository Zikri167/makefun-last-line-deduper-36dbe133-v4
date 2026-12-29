# makefun-last-line-deduper-36dbe133-v4

[![make.fun · u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/Zikri167/makefun-last-line-deduper-36dbe133-v4/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/Zikri167/makefun-last-line-deduper-36dbe133-v4/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)

A fast Node 22 last-line deduper. It reads LF-separated, byte-exact lines and
writes each distinct line exactly once: the copy from its last occurrence,
ordered by the position of that last occurrence, every line LF-terminated.

The implementation scans forward once to collect line offsets, then walks
backwards so the first sighting of a line is its last occurrence. Tiny lines
use a bitmap, 3-4 byte lines pack exactly into an int32 key, and longer lines
use sampled FNV-1a hashing in an open-addressing table with full byte
verification on hash matches. Kept lines are copied backwards into the output
buffer, which produces last-occurrence order with no extra pass.

## Run it

```sh
node main.ts input.in output.out
```

With no arguments it processes every `.in` file in `/input` and writes the
matching `.out` files to `/output`.

## License

MIT
