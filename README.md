# mindfulness-cli

A mindfulness bell for your terminal. It rings on your schedule and asks you to pick one of your own routines.

It works offline, needs no account, and keeps your config and history in plain files on your computer. See [CHANGELOG.md](CHANGELOG.md) for what each version adds.

![mindfulness-cli: init, a bell, the Reset routine with a log line, and the day's summary](docs/demo.gif)

## Install

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install -g mindfulness-cli
```

`mindful` and `mindfulness-cli` are the same command. To try it without installing, run `npx mindfulness-cli`.

## Quick start

1. Create the config. It comes with two example routines:

   ```bash
   mindful init
   ```

2. Edit `~/.mindfulness-cli/config.yaml`: your active hours, the schedule (`every: 30` or `at: [25, 55]`), the sound and your routines. The comments in the file explain each setting.
3. Start the app and leave its terminal tab open:

   ```bash
   mindful
   ```

   When the bell rings, pick a routine with `↑` `↓` and `enter`, snooze with `s` or skip with `x`. Type `/help` for the commands, for example `/log` to write down what you are doing.
4. See a day's history:

   ```bash
   mindful --summarize yesterday
   ```

5. Optional: open the app at login with `mindful autostart on`.

The history is saved in `~/.mindfulness-cli/history.jsonl`. Set `MINDFULNESS_CLI_HOME` to keep both files in another folder.

## Hooks

A hook is a command of your own that runs when something happens in the app. Add `hooks` to `config.yaml`, with one command for each event you want, and restart the app:

```yaml
hooks:
  bell: say "Time to check in"
  done: echo "$MINDFUL_TIME $MINDFUL_ROUTINE" >> ~/routines.txt
```

| Event | When it runs |
|---|---|
| `bell` | The bell rings. |
| `done` | You finish a routine. |
| `skipped` | You skip a bell. |
| `snoozed` | You snooze a bell. |

The command can read these environment variables:

| Variable | What it holds | Set for |
|---|---|---|
| `MINDFUL_EVENT` | The event, for example `done` | every event |
| `MINDFUL_TIME` | When the bell rang, for example `2026-12-08T11:30:00+09:00` | every event |
| `MINDFUL_ROUTINE` | The name of the routine | `done` |
| `MINDFUL_TASKS_DONE`, `MINDFUL_TASKS_TOTAL` | How many tasks you ticked, and how many there are | `done` |
| `MINDFUL_LOG` | The text you typed, if any | `done` |
| `MINDFUL_SNOOZE_MINUTES` | How long the snooze is | `snoozed` |

- Commands run in `sh` on macOS and Linux, and in `cmd` on Windows, where a variable is written `%MINDFUL_ROUTINE%`.
- The app does not wait for a hook and does not show its output. If a hook fails, the app says so once and keeps running.
- For anything longer than one line, put it in a script and use the path of the script as the command.

## Run it from source

```bash
git clone https://github.com/LiryzLLC/mindfulness-cli.git
cd mindfulness-cli
npm install
npm run build
node dist/cli.js init
node dist/cli.js

```

`init` creates the config file and prints where it is. The file explains each setting in its comments. `node dist/cli.js --help` lists the commands.

## How the project is run

The project is built in the open. The issues are the single source of truth:

- Requirements and the list of phases: [#1](../../issues/1)
- Decisions, including the framework: [#2](../../issues/2)
- What the app looks like: [#3](../../issues/3)

## Support

mindfulness-cli is free and open source. If it helps you, you can [buy the maintainers a coffee](https://buymeacoffee.com/liryz).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[MIT](LICENSE)
