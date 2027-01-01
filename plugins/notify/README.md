# Notifications

Push notifications on a phone or desktop, also with Pi Roam closed, when a session:

- answers, and you haven't seen the answer after 8 seconds;
- fails;
- asks for something that waits in your Inbox.

Pressing one opens the session.

## Turn it on

On each device: your settings (your name at the top right) → **Notifications** → **Notify me on this device**, then
**Send a test**. It needs HTTPS. On an iPhone or iPad it works only in Pi Roam opened from the home screen.

## Good to know

- An answer counts as seen once it is on a visible screen on any of your devices. Failures and requests are told either way.
- A session at work again after an answer is told once it rests.
- Messages go through the browser's push service (Apple, Google, Mozilla, Microsoft), encrypted so that it can't read
  them. They hold the session's or place's name and what happened, never anything from the conversation.
- The devices and the signing key are in Pi's database, not in this repository.
- Signing a device out doesn't stop its notifications. For a lost one, use **Turn off on all my devices**.
- What happens while Pi's server is down or restarting isn't told.
- It adds a service worker of its own for `/x/local.notify/`, beside Pi Roam's.

## Tests

Pi Roam can't be installed inside the plugin's folder for the server tests: put `node_modules` in the folder above a copy.
`npm test` runs the rules, the encryption (RFC 8291's example) and a real server; `npm run test:page` needs Chromium.
