# Subscription usage

Two bars at the bottom of the coding sidebar: Claude's 5-hour window and its week. The fill is how much is used (amber from
70%, red from 90%), the line how far through the window now is, and the time at the end when it starts over. A fill past
the line means you use it faster than it lasts. Without a Claude login it shows OpenCode Go's windows. Click it for every
window and Refresh. The numbers come from each service, for the whole account.

It needs a model provider in Global signed in with a Claude **subscription** (not an API key), or an OpenCode Go key.
Only owners of this Pi see it.

## Good to know

- A service is asked at most every 3 minutes, only while a tab with the coding app is in front; Refresh at most every 15 s. A 429 is
  waited out. After a failure the last good figures stay, with their age. Nothing is stored.
- A login's secret goes only to that service's own usage address, and is never stored, logged or shown.
- Anthropic's usage endpoint is undocumented. An answer this version can't read says which fields it had.
- A login with a custom configuration (address, headers, model overrides) is not read.
- Pi Roam has no slot at the sidebar's bottom: the row is the list's last section, held there by the CSS at the end of
  `bars.module.css`, which uses Pi Roam's own markup. If an update changes that, the row stands below Archive instead.
- Pi Roam's collapsed sidebar shows no such rows, so the meter is away there.
