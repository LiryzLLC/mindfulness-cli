# Records docs/demo.gif with vhs (https://github.com/charmbracelet/vhs).
# Install mindfulness-cli first, then run from the repository root:
#   vhs docs/demo.tape
# It uses /tmp/mindful-demo as the home folder. The setup waits for the next minute, so the bell rings during the recording.

Output docs/demo.gif
Set Shell bash
Set FontSize 16
Set Width 1000
Set Height 560
Set Padding 16
Set TypingSpeed 50ms
Set WaitPattern /^\$\s*$/

Hide
Type `[ -e /tmp/mindful-demo ] && mv /tmp/mindful-demo "$(mktemp -d)"; mkdir /tmp/mindful-demo` Enter
Type `unset MINDFULNESS_CLI_HOME; export HOME=/tmp/mindful-demo PS1='$ '` Enter
Type "clear" Enter
Show

Type "mindful init" Sleep 300ms Enter
Sleep 2.5s

Hide
Type `sed -i.bak -e 's/every: 30/every: 1/' -e 's/sound: default/sound: off/' -e 's/"09:00"/"00:00"/' -e 's/"23:00"/"23:59"/' ~/.mindfulness-cli/config.yaml` Enter
Type `until [ "$(date +%S)" = 52 ]; do sleep 0.5; done; clear` Enter
Wait@70s
Show

Type "mindful" Sleep 300ms Enter
Wait+Screen@20s /Pick a routine/
Sleep 2s
Enter
Sleep 1.5s
Space
Sleep 1s
Space
Sleep 1s
Type "writing the release notes"
Sleep 1s
Enter
Sleep 2.5s
Type "/quit" Sleep 300ms Enter
Sleep 1s

Type "mindful --summarize" Sleep 300ms Enter
Sleep 4s
