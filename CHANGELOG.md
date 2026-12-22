# Changelog

All notable changes to this project are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Hooks: your own commands that run when the bell rings, or when you finish, skip or snooze it. Set them under `hooks` in the config file.

## [0.1.0] - 2026-12-14

The first release. The requirements are in #1.

### Added

- A bell on your schedule: every N minutes (default 30) or at fixed minutes of each hour, only inside your active hours (F1, F2).
- When the bell rings: a desktop notification, a sound that can be changed or turned off, and the routine picker in the terminal (F3, F7).
- Routines from your config file. Pick one and tick its tasks, snooze, or skip (F4, F5).
- Log tasks that ask for one line, and `/log` for a longer note at any time (F6).
- Local history in `~/.mindfulness-cli/history.jsonl`, today's counts on screen, and `--summarize [DATE]` for one day (F8).
- One bell after the computer wakes from sleep, not a backlog (F9).
- `autostart on|off|status` to open the app in a terminal window at login (F10).
- `init` to create a sample config with two example routines.
- In-app commands: `/snooze`, `/skip`, `/log`, `/pause`, `/routines`, `/today`, `/config`, `/help`, `/quit`.
- `mindful` as a shorter name for `mindfulness-cli`.
- Runs on macOS, Windows and Linux with Node.js 22 or newer. No network use and no account.

[0.1.0]: https://github.com/LiryzLLC/mindfulness-cli/releases/tag/v0.1.0
