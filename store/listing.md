# Store listing

Text and answers for the Chrome Web Store and Microsoft Edge Add-ons. Upload
`release/takumi-cache-check-<version>.zip` (from `npm run zip`) and the pictures
in `store/images/` (from `npm run store-images`).

| Field               | Chrome Web Store                                                          | Edge Add-ons        |
| ------------------- | ------------------------------------------------------------------------- | ------------------- |
| Name                | from the package                                                          | from the package    |
| Category            | Developer Tools                                                           | Developer tools     |
| Languages           | English, Japanese                                                         | English, Japanese   |
| Icon                | `icon-128.png`                                                            | `logo-300.png`      |
| Screenshots         | `en/` for English, `ja/` for Japanese (5 each)                            | the same            |
| Small tile          | `promo-small.png`                                                         | `promo-small.png`   |
| Large tile          | `promo-large.png` (marquee)                                               | `promo-large.png`   |
| Homepage / website  | <https://github.com/moriyama-dev/takumi-cache-check>                      | the same            |
| Support             | <https://github.com/moriyama-dev/takumi-cache-check/issues>               | the same            |
| Privacy policy      | <https://github.com/moriyama-dev/takumi-cache-check/blob/main/PRIVACY.md> | the same            |
| Mature content      | No                                                                        | No                  |
| Price, distribution | Free, public, all regions                                                 | Public, all markets |

## Short description

Comes from `extDescription` in `public/_locales/*/messages.json`; it cannot be
typed in at the stores.

## Detailed description — English

```text
See whether visitors get a page from Cloudflare's cache or from your server, and if it is not cached, why not.

If you run a website, your own browser is the worst place to judge its cache: you are signed in, so you are always sent past it. Click the toolbar button, and Takumi Cache Check asks for the page once more the way a first-time visitor would, without cookies. Then it tells you in plain words what came back.

WHAT YOU SEE
• Whether the page came from the cache, how old the copy is, and how long the answer took
• If it did not: whether the server asked not to store it, no Cache Rule covers it, or the site does not go through Cloudflare at all
• Whether visitors are redirected somewhere else
• The response headers behind the verdict

ON WORDPRESS, WITH THE FREE TAKUMI EDGE CACHE PLUGIN
• The reason a page is not cached, such as a cookie, a header or a setting
• A hint where to look when WordPress allows caching and it still does not happen
• "Purge this page" for signed-in administrators. The page is then checked again, to confirm that the old copy is gone

ON THE TOOLBAR BUTTON
Turn it on for a site you run, and the button shows the status of every page you open there: HIT, OLD, MISS or NO. The browser asks for permission for that one site only, and turning it off gives the permission back.

PRIVACY
• No account and no API token to enter
• No analytics. The extension talks only to the site you are checking
• It looks at a page only when you click the button, or on sites where you turned on the toolbar status

GOOD TO KNOW
This is a tool for people who look after a website. It does not make a site faster by itself. The check is a real page request, so it can put a page into the cache just as a visitor would.

In English and Japanese. Open source (MIT):
https://github.com/moriyama-dev/takumi-cache-check

Report a problem or request a feature: https://github.com/moriyama-dev/takumi-cache-check/issues
The popup has links that fill in the form for you.

Cloudflare is a trademark of Cloudflare, Inc. This extension is not affiliated with or endorsed by Cloudflare.
```

## Detailed description — Japanese

```text
見ているページが、訪問者に Cloudflare のキャッシュから届くのか、サーバーから届くのかを表示します。キャッシュされていないときは、その理由も分かります。

サイトの持ち主が、自分のブラウザーでキャッシュの効き具合を確かめるのは難しいものです。ログインしているので、いつもキャッシュを通らないからです。ツールバーのボタンを押すと、Takumi Cache Check が、初めて来た訪問者と同じように Cookie なしでページを取り直し、結果を言葉で説明します。

■ 分かること
・ページがキャッシュから届いたか、いつ保存されたコピーか、応答までの時間
・キャッシュから届かなかったときは、サーバーが「保存しない」と指定したのか、Cache Rule の対象外なのか、そもそも Cloudflare を通っていないのか
・訪問者が別のページへ転送されるかどうか
・判断のもとになった応答ヘッダー

■ WordPress に無料の Takumi Edge Cache プラグインを入れている場合
・Cookie、ヘッダー、設定など、キャッシュされない理由
・WordPress が許可しているのにキャッシュされないとき、どこを確認すればよいか
・管理者でログインしていれば「このページをパージ」。そのあとページを取り直して、古いコピーが消えたことまで確かめます

■ ツールバーのボタンに表示
自分のサイトでオンにすると、そのサイトで開いたページの状態が HIT、OLD、MISS、NO でボタンに出ます。ブラウザーが許可を求めるのは、そのサイトの分だけです。オフにすれば、許可も取り消されます。

■ プライバシー
・アカウントも API トークンも不要です
・利用状況の分析はしません。通信する相手は、確認しているサイトだけです
・ページを見るのは、ボタンを押したときと、ツールバーの表示をオンにしたサイトだけです

■ 知っておいてほしいこと
サイトを管理する人のための道具です。この拡張機能がサイトを速くするわけではありません。確認は本物のリクエストなので、訪問者が来たときと同じように、ページがキャッシュに入ることがあります。

表示は日本語と英語です。オープンソース（MIT）:
https://github.com/moriyama-dev/takumi-cache-check

問題の報告・要望: https://github.com/moriyama-dev/takumi-cache-check/issues
拡張機能の画面にある「問題を報告」「要望を伝える」からは、必要な情報が入った状態で送れます。

Cloudflare は Cloudflare, Inc. の商標です。この拡張機能は Cloudflare とは関係なく、同社の承認を受けたものでもありません。
```

## Search terms (Edge, at most 7)

- English: `cloudflare cache`, `cf-cache-status`, `cache checker`, `purge cache`, `wordpress cache`, `response headers`
- Japanese: `cloudflare キャッシュ`, `cf-cache-status`, `キャッシュ 確認`, `キャッシュ 削除`, `wordpress キャッシュ`, `応答ヘッダー`

## Single purpose

```text
Shows the owner of a website whether visitors get the current page from Cloudflare's cache and why, and lets them purge that page.
```

## Permission justifications

`activeTab`

```text
Gives access to the current tab at the moment the user clicks the toolbar button, so that the extension can check that one page without standing access to any site.
```

`scripting`

```text
When the user clicks the toolbar button, runs a small function from the package in the current tab. It requests the same page again without cookies and reads the caching headers of the response, and looks in the WordPress admin bar for the purge link of the Takumi Edge Cache plugin. If the user clicks "Purge this page", a second function opens that link.
```

`storage`

```text
Uses chrome.storage.session only. Keeps the address and the caching headers of the last page load of each tab, on sites where the user turned on the toolbar status, so that the button can show it. It is gone when the browser closes.
```

`webRequest`

```text
Reads the response headers of page loads (main frame only) to show the cache status on the toolbar button. Works only on sites where the user turned this on in the popup. Requests are observed, never blocked or changed.
```

Host permissions (optional, `http://*/*` and `https://*/*`)

```text
Nothing is granted at installation. The patterns are optional because the extension cannot know which site the user runs. When the user turns on the toolbar status for a site, the browser asks for access to that one site. Turning it off removes the access.
```

Remote code: **No**. All code is in the package.

## Data usage

The Chrome Web Store counts data as handled even if it stays on the user's
computer, so do not leave everything blank.

- Tick **Web history** (the address and headers of the last page of each tab,
  on sites where the toolbar status is on) and **Website content** (the purge
  link in the admin bar). Leave the rest blank.
- Tick all three statements: not sold or passed on to third parties, not used
  for anything but the single purpose, not used for creditworthiness or lending.
- Edge asks the same; answer the same way.

These answers, `PRIVACY.md` and what the extension does have to agree. Change
them together.

## Test instructions (Chrome, at most 500 characters)

```text
No account needed.
1. Open https://developers.cloudflare.com/ and click the toolbar button: visitors get the page from the cache.
2. Open https://www.wikipedia.org/ and click it: the page does not go through Cloudflare.
3. Tick "Show the status on the toolbar button for this site", allow access, load another page: the button shows the status. Untick to remove access.
"Purge this page" appears only for a signed-in admin of a WordPress site with the Takumi Edge Cache plugin (see screenshot 4).
```

## Notes for certification (Edge)

```text
No account is needed for the main feature.

1. Open https://developers.cloudflare.com/ and click the toolbar button. The popup reports that visitors get the page from Cloudflare's cache.
2. Open https://www.wikipedia.org/ and click the button. The popup reports that the page does not go through Cloudflare.
3. Tick "Show the status on the toolbar button for this site", allow access when the browser asks, and load another page of that site. The button shows the status. Untick it to remove the access.

"Purge this page" appears only for a signed-in administrator of a WordPress site with the Takumi Edge Cache plugin (https://github.com/moriyama-dev/takumi-edge-cache). Screenshot 4 shows it. scripts/e2e-wordpress.mjs in the source code tests it.

Source code: https://github.com/moriyama-dev/takumi-cache-check
```

## Before each submission

1. Release the version on GitHub first (tests, macOS test, tag).
2. If the popup changed, run `npm run store-images` and look at every picture.
3. Upload the zip of that release.
