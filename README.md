# Sixteen

A first song in sixteen short lessons, made with [Discobot](https://github.com/iw978599/discobot)'s own
instruments.

**Open it: https://iw978599.github.io/discobot-sixteen/**

Lesson one is a kick drum. Every lesson adds to the same song (a clap, hats, a bass, chords, a tune, a room,
an arrangement) and says why it works while it plays. The sixteenth hands over the finished thing: a link
that opens in Discobot, with every part on an instrument that can be taken apart.

No account, nothing uploaded. The song is kept in the browser it was made in, and travels inside its link.

## Working on it

```bash
git clone --recurse-submodules https://github.com/iw978599/discobot-sixteen.git
npm ci
npm run dev          # http://localhost:3200/discobot-sixteen/
npm run typecheck
npm test
```

- `src/lessons.ts`: the lessons, as data. A goal is ticked by looking at the song, so any right answer counts.
- `src/song.ts`: the small song a person makes, and how it becomes a Discobot project.
- `src/events.ts`: what that project plays, read by Discobot's own code.
- `src/play.ts`: plays it on Discobot's sound engine while it is being changed.
- `src/editors.ts`: the machine's rows, grids and sliders.

Discobot is in `vendor/discobot`, pinned to a commit. GPL-3.0, as Discobot is. The typeface is Gabarito
(SIL Open Font License 1.1).
