# game/

Delivery space. The generated MVP is placed here.

Expected after delivery:

```
game/
  package.json
  tsconfig.json
  vite.config.ts
  index.html
  src/
  tests/
  README.md   <- replaces this file; includes the three "how to add" guides
```

Until `package.json` exists, CI skips this folder.
