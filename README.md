# Takumi Cache Check

English | [日本語](README.ja.md)

See whether visitors get a page from Cloudflare's cache or from your server —
and if it is not cached, why not.

Found a problem, or want something added?
[Open an issue](https://github.com/moriyama-dev/takumi-cache-check/issues).

When you run a site behind Cloudflare, your own browser is the worst place to
judge its cache: you are signed in, so you are always sent past it. Takumi
Cache Check asks for the page again the way a first-time visitor would, without
cookies, and tells you in plain words what came back.

It is made for site owners. It does not make a site faster by itself; that is
the work of Cloudflare and, on WordPress, of a plugin such as
[Takumi Edge Cache](https://github.com/moriyama-dev/takumi-edge-cache).

Works in Google Chrome and Microsoft Edge (version 116 or newer) on Windows,
macOS and Linux. In English and Japanese.

## What it shows

Open a page and click the toolbar button.

| You see                                      | `cf-cache-status`     | What it means                                                         |
| -------------------------------------------- | --------------------- | --------------------------------------------------------------------- |
| Comes from Cloudflare's cache                | `HIT`, `REVALIDATED`  | Visitors get a stored copy. The age of the copy is shown.             |
| Comes from Cloudflare's cache, past its time | `STALE`, `UPDATING`   | An expired copy, handed out while a new one is fetched.               |
| Came from your server this time              | `MISS`, `EXPIRED`     | There was no fresh copy. Check again: the next one should be a `HIT`. |
| Not cached: the answer says not to keep it   | `BYPASS`              | A Cache Rule covers the page, but the server asked not to store it.   |
| Not cached: no Cloudflare rule covers it     | `DYNAMIC`             | Cloudflare does not cache web pages unless a Cache Rule says so.      |
| Does not go through Cloudflare               | no Cloudflare headers | The proxy (orange cloud) is off, or the site does not use Cloudflare. |

It also shows how long the answer took, whether visitors are redirected, and
the response headers behind the verdict.

### With the Takumi Edge Cache plugin

On WordPress sites with the plugin, two more things work:

- **The reason.** The plugin says why a page is not cached — a cookie, a
  `Vary` header, a password, a setting — and the popup puts it into words. If
  WordPress allows caching and Cloudflare still does not do it, you get a hint
  where to look.
- **Purge this page.** Signed in as an administrator, with the admin bar
  showing, you can purge the page from the popup. The extension then asks for
  the page once more to confirm that the old copy is really gone.

### On the toolbar button

Turn on **Show the status on the toolbar button for this site** to see the
status of every page you open on that site without clicking: `HIT`, `OLD`
(expired copy), `MISS`, `NO` (not cached) or `-` (nothing to report). This is
about your own page load, so expect `NO` while you are signed in.

The browser asks for permission for that one site. Turn the switch off to give
the permission back.

## Install

There are two ways to install Takumi Cache Check. Both work on Windows, macOS
and Ubuntu.

### From the Chrome Web Store (easiest, updates by itself)

Open [Takumi Cache Check in the Chrome Web Store](https://chromewebstore.google.com/detail/clapjapcdpjlfneplclfnkgokkmajjjg)
and click **Add to Chrome**. Then pin the button to the toolbar from the
extensions (puzzle piece) menu.

Microsoft Edge can install it from the same page: click **Get**, choose
**Allow** if Edge asks about extensions from other stores, then **Add
extension**.

### From GitHub

1. Download `takumi-cache-check.zip` from the
   [latest release](https://github.com/moriyama-dev/takumi-cache-check/releases/latest).
2. Unzip it into a folder that you will keep, for example `takumi-cache-check`
   in your home folder.
   - **Windows:** right-click the file → **Extract All...**
   - **macOS:** double-click the file in Finder.
   - **Ubuntu:** right-click the file in Files → **Extract**.
3. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge).
4. Turn on **Developer mode**, click **Load unpacked** and choose the folder.
5. Pin the button to the toolbar from the extensions (puzzle piece) menu.

Leave the folder where it is: the browser loads the extension from it every
time it starts.

### From GitHub with one command

These commands download the latest release into the `takumi-cache-check` folder
in your home folder. Run the same command again to update, then click
**Reload** on the Takumi Cache Check card in `chrome://extensions` or
`edge://extensions`.

macOS and Ubuntu (Terminal):

```sh
curl -fsSL -o /tmp/takumi-cache-check.zip https://github.com/moriyama-dev/takumi-cache-check/releases/latest/download/takumi-cache-check.zip && rm -rf ~/takumi-cache-check && mkdir ~/takumi-cache-check && unzip -q /tmp/takumi-cache-check.zip -d ~/takumi-cache-check
```

On Ubuntu, install `unzip` first if the command is missing:
`sudo apt install unzip`.

Windows (PowerShell):

```powershell
Invoke-WebRequest https://github.com/moriyama-dev/takumi-cache-check/releases/latest/download/takumi-cache-check.zip -OutFile "$env:TEMP\takumi-cache-check.zip"; Remove-Item "$HOME\takumi-cache-check" -Recurse -Force -ErrorAction SilentlyContinue; Expand-Archive "$env:TEMP\takumi-cache-check.zip" "$HOME\takumi-cache-check"
```

The first time, load the folder with **Load unpacked** as in step 4 above.

## Permissions and privacy

Nothing is sent to anyone but the site you are checking: no analytics, no
server of ours. There is no Cloudflare token to enter. See [PRIVACY.md](PRIVACY.md).

| Permission                                 | What it is for                                                                    |
| ------------------------------------------ | --------------------------------------------------------------------------------- |
| `activeTab`, `scripting`                   | Check the page you are on, at the moment you click the button                     |
| `webRequest`, and access to a site you add | Read the response headers for the toolbar button, on sites where you turned it on |
| `storage`                                  | Remember the last page load of each tab until the browser closes                  |

## Good to know

- The check is a real request. If the page was not cached, the check itself may
  put it into the cache, just as a visitor would.
- Cloudflare keeps a separate cache in each of its data centers. You see the
  one nearest to you.
- Pages behind HTTP authentication, or on a site that shows visitors a security
  challenge, cannot be judged this way; the popup says so.

## Development

Needs Node.js 22.18 or newer.

```sh
npm install
npm run build       # dist/, load it with "Load unpacked"
npm run typecheck
npm run lint
npm test            # unit tests
npm run e2e         # in a real browser; set CHROME_PATH to its binary
npm run zip         # release/takumi-cache-check-<version>.zip
```

The end-to-end test serves its own pages behind a pretend Cloudflare on
127.0.0.1. `test/browsers/browsers.sh test` runs it in the released Chrome and
Edge, with a window, in Docker containers without network access. On Ubuntu, a
browser outside Docker may need `E2E_NO_SANDBOX=1`.

`scripts/e2e-wordpress.mjs` tries the purge button on WordPress with the real
Takumi Edge Cache plugin.

## License

[MIT](LICENSE)

Cloudflare is a trademark of Cloudflare, Inc. This project is not affiliated
with Cloudflare.
