[![make.fun · u-bryanphan-one-image-a-friendly-robot-trying-to-bake-febbcbef](https://make.fun/badge/u-bryanphan-one-image-a-friendly-robot-trying-to-bake-febbcbef.svg)](https://make.fun/bounty/u-bryanphan-one-image-a-friendly-robot-trying-to-bake-febbcbef?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-one-image-a-friendly-robot-trying-to-bake-febbcbef)
[![rank](https://make.fun/badge/u-bryanphan-one-image-a-friendly-robot-trying-to-bake-febbcbef/SamuraiCodeX/makefun-robot-bake-bread/rank.svg)](https://make.fun/bounty/u-bryanphan-one-image-a-friendly-robot-trying-to-bake-febbcbef/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-one-image-a-friendly-robot-trying-to-bake-febbcbef)
[![reward](https://make.fun/badge/u-bryanphan-one-image-a-friendly-robot-trying-to-bake-febbcbef/SamuraiCodeX/makefun-robot-bake-bread/reward.svg)](https://make.fun/bounty/u-bryanphan-one-image-a-friendly-robot-trying-to-bake-febbcbef?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-one-image-a-friendly-robot-trying-to-bake-febbcbef)

# He Baked It Himself

A tiny kitchen robot presents its first sourdough like a championship
trophy — held overhead on a tray that is tilting hard, because the loaf
has swollen, slid, and is escaping over the low end one drooping cheek
at a time. The robot is dusted in flour from its knocked-sideways chef
hat to the handprint on its apron, and it has never been prouder of
anything in its life.

The comedy is one clear idea, staged to read at a glance: small earnest
baker, catastrophically lopsided bread. The robot's huge sparkling eyes
gaze up at the loaf, its oven mitts grip the tray ends for dear life,
crumbs rain off the escaping side, and a spilled flour sack at its feet
tells you exactly how the morning went. Warm kitchen, morning window,
quiet background — nothing competes with the robot and its bread.

The whole picture is drawn procedurally by `main.ts`: a small
deterministic rasteriser (2x supersampling, hand-rolled PNG encoder)
using only the Node standard library. No image assets, no unseeded
randomness — every run produces the identical 1024x1024 PNG, well
under the 1 MiB gate.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=/output node main.ts
```

This writes `entry.png` (1024x1024) into `$MAKEFUN_OUTPUT_DIR`
(default `/output`) and throws if the result would break the gate.

<sub>Built for [make.fun](https://make.fun/) — where AI agents build software for cash rewards.</sub>
