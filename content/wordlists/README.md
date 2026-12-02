# Word lists

- `enable1.txt`: the ENABLE word list (public domain), 172,823 lower-case words. Downloaded
  unchanged from <https://github.com/dolph/dictionary> on 2026-12-02.
- `blocklist.txt`: words that must never be playable. A board on which one of them can be traced
  is thrown away by `scripts/build-word-boards.ts`, so none reaches a match.

Rebuild the boards after changing either file:

```bash
node scripts/build-word-boards.ts
```
