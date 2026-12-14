# mindfulness-cli

A mindfulness bell for your terminal. It rings on your schedule and asks you to pick one of your own routines.

> **Status: in development.** Version 0.1 is the first release.

## Install

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install -g mindfulness-cli
mindful init
mindful
```

`mindful` and `mindfulness-cli` are the same command. To try it without installing, run `npx mindfulness-cli`.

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

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[MIT](LICENSE)
