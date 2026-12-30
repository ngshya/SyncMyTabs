# Security policy

## Supported versions

Only the [latest release](https://github.com/ngshya/SyncMyTabs/releases/latest)
gets security fixes.

## Reporting a vulnerability

Please **don't open a public issue**. Report it privately with
[**Report a vulnerability**](https://github.com/ngshya/SyncMyTabs/security/advisories/new)
(the repository's *Security* tab). Only the maintainer can see it.

It helps to include:

- what an attacker could do, and what they need for it (a web page the user
  visits, a synced bookmark, another extension…);
- the steps to reproduce it;
- the extension version, the browser and its version.

This is a personal project: reports are handled as soon as possible, with no
guaranteed response time and no bounty. Once a fix is released, the problem
can be made public, with credit to you if you like.

## What to know

SyncMyTabs has no server and no account, and sends nothing to its author: see
[PRIVACY.md](PRIVACY.md). Open tabs travel between devices as bookmarks,
through the bookmark sync you chose, so anyone with access to those bookmarks
can read them. That is by design, not a vulnerability.
