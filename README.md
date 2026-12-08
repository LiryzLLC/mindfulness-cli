# mindfulness-cli

A mindfulness bell for your terminal.

It rings at times you choose during your active hours and asks you to pick one of your own routines: a short list of tasks such as "three slow breaths, check today's plan, write one line about what I am doing". You notice drift early and get back on track. Every bell is saved to a local history.

> **Status: planning.** There is nothing to install yet. Version 0.1 is being designed in the open, one phase at a time. See [the root issue](../../issues/1).

## What it will look like

Waiting between bells:

```text
 mindfulness-cli                       active 09:00–23:00 · every 30 min

 10:00  ✓ Reset      3/3 tasks   "writing the scheduler tests"
 10:30  » skipped
 11:00  ✓ Stretch    2/2 tasks

 next bell 11:30 (in 12 min) · today: 2 done, 1 skipped
 > _                                              type / for commands
```

When the bell rings:

```text
 ┌ 11:30  Bell ──────────────────────────────────────────────┐
 │  Pick a routine                                            │
 │  ❯ Reset      breathe · check plan · log                   │
 │    Stretch    stand up · shoulders                         │
 │    Water      drink a glass                                │
 │                                                            │
 │  enter pick    s snooze 5 min    x skip                    │
 └────────────────────────────────────────────────────────────┘
```

## Planned for version 0.1

- A bell on a fixed interval, or at fixed minutes of each hour (for example :25 and :55).
- Active hours, so the bell stays quiet outside them.
- Your own routines, each a short list of tasks.
- Pick a routine, snooze, or skip.
- A desktop notification and an optional sound when the bell rings.
- A local history of every bell, with a daily summary.
- No account, no network use. Config and history are plain files on your computer.

## How this project is run

The work follows eight phases. Version 0.1 has one root issue, [#1](../../issues/1). It holds the requirements and, after the release, the evaluation. Every other phase is a sub-issue of it:

1. Requirements definition (the root issue)
2. Planning
3. External design
4. Internal design
5. Implementation
6. Testing
7. Release
8. Evaluation (recorded in the root issue)

Decisions are recorded in those issues, so the history shows what was decided and why. All of them carry the [`phase` label](../../issues?q=label%3Aphase).

## Contributing

Comments on the phase issues are the most useful help right now. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[MIT](LICENSE)
