# Takumi Cache Check

[English](README.md) | 日本語

見ているページが、訪問者に Cloudflare のキャッシュから届くのか、サーバーから届くのかを表示します。キャッシュされていないときは、その理由も分かります。

不具合の報告や要望は [Issues](https://github.com/moriyama-dev/takumi-cache-check/issues) へどうぞ。

Cloudflare を通したサイトの持ち主が、自分のブラウザーでキャッシュの効き具合を確かめるのは難しいものです。ログインしているので、いつもキャッシュを通らないからです。Takumi Cache Check は、初めて来た訪問者と同じように Cookie なしでページを取り直し、結果を言葉で説明します。

サイトを管理する人のための道具です。この拡張機能がサイトを速くするわけではありません。速くするのは Cloudflare と、WordPress なら [Takumi Edge Cache](https://github.com/moriyama-dev/takumi-edge-cache) のようなプラグインです。

Google Chrome と Microsoft Edge（バージョン 116 以降）で使えます。Windows、macOS、Linux に対応しています。表示は英語と日本語です。

## 分かること

ページを開いて、ツールバーのボタンを押します。

| 表示                                                        | `cf-cache-status`         | 意味                                                                          |
| ----------------------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------- |
| Cloudflare のキャッシュから届いています                     | `HIT`、`REVALIDATED`      | 保存されたコピーが届いています。いつ保存されたかも表示します                  |
| Cloudflare のキャッシュから、期限切れのコピーが届いています | `STALE`、`UPDATING`       | 新しいコピーを取り直すあいだ、古いコピーが届いています                        |
| 今回はサーバーから届きました                                | `MISS`、`EXPIRED`         | 新しいコピーがありませんでした。もう一度確認すると、次は `HIT` になるはずです |
| キャッシュされていません（保存しない指定があります）        | `BYPASS`                  | Cache Rule の対象ですが、サーバーが「保存しない」と指定しています             |
| キャッシュされていません（ルールの対象外です）              | `DYNAMIC`                 | Cloudflare は、Cache Rule が無いとページをキャッシュしません                  |
| Cloudflare を通っていません                                 | Cloudflare のヘッダーなし | プロキシ（オレンジ色の雲）がオフか、Cloudflare を使っていないサイトです       |

ほかに、応答までの時間、訪問者が別のページへ転送されるかどうか、判断のもとになった応答ヘッダーも見られます。

### Takumi Edge Cache プラグインと一緒に使うと

プラグインを入れた WordPress サイトでは、次の2つも使えます。

- **理由の表示**: Cookie、`Vary` ヘッダー、パスワード、設定など、キャッシュしない理由をプラグインが返すので、それを言葉で表示します。WordPress が許可しているのに Cloudflare が保存していないときは、どこを見ればよいかも案内します。
- **このページをパージ**: 管理者でログインし、管理バーが出ている状態なら、その場でページをパージできます。そのあとページをもう一度取り直して、古いコピーが本当に消えたかを確かめます。

### ツールバーのボタンに表示する

「**このサイトでは、ツールバーのボタンに状態を表示する**」をオンにすると、そのサイトで開いたページの状態が、押さなくても分かります。`HIT`、`OLD`（期限切れのコピー）、`MISS`、`NO`（キャッシュされていない）、`-`（情報なし）の5種類です。これは自分がページを開いたときの状態なので、ログイン中は `NO` になります。

オンにすると、ブラウザーがそのサイトへの許可を求めます。オフにすれば、許可も取り消されます。

## インストール

入れ方は2つあります。どちらも Windows、macOS、Ubuntu で使えます。

### Chrome ウェブストアから入れる（一番簡単。自動で更新されます）

[Chrome ウェブストアの Takumi Cache Check](https://chromewebstore.google.com/detail/clapjapcdpjlfneplclfnkgokkmajjjg) を開いて、「Chrome に追加」（Add to Chrome）を押します。そのあと、拡張機能（パズルのピース）のメニューから、ボタンをツールバーに固定します。

Microsoft Edge でも、同じページから入れられます。「インストール」（Get）を押し、ほかのストアの拡張機能を許可するか聞かれたら「許可」（Allow）を選んで、「拡張機能の追加」（Add extension）を押します。

### GitHub から入れる

1. [最新のリリース](https://github.com/moriyama-dev/takumi-cache-check/releases/latest)から `takumi-cache-check.zip` をダウンロードします。
2. ずっと置いておくフォルダーに展開します（例: ホームフォルダーの `takumi-cache-check`）。
   - **Windows**: ファイルを右クリック →「すべて展開」
   - **macOS**: Finder でダブルクリック
   - **Ubuntu**: ファイルを右クリック →「展開」
3. `chrome://extensions`（Chrome）または `edge://extensions`（Edge）を開きます。
4. 「デベロッパー モード」（Edge は「開発者モード」）をオンにし、「パッケージ化されていない拡張機能を読み込む」（Edge は「展開して読み込み」）を押して、フォルダーを選びます。
5. 拡張機能（パズルのピース）のメニューから、ボタンをツールバーに固定します。

ブラウザーは起動のたびにこのフォルダーから読み込むので、フォルダーは動かさないでください。

### GitHub からコマンド1つで入れる・更新する

最新版を、ホームフォルダーの `takumi-cache-check` に入れるコマンドです。更新するときも同じコマンドを実行し、`chrome://extensions` または `edge://extensions` で Takumi Cache Check の「再読み込み」を押します。

macOS と Ubuntu（ターミナル）:

```sh
curl -fsSL -o /tmp/takumi-cache-check.zip https://github.com/moriyama-dev/takumi-cache-check/releases/latest/download/takumi-cache-check.zip && rm -rf ~/takumi-cache-check && mkdir ~/takumi-cache-check && unzip -q /tmp/takumi-cache-check.zip -d ~/takumi-cache-check
```

Ubuntu で `unzip` が無いときは、先に `sudo apt install unzip` を実行します。

Windows（PowerShell）:

```powershell
Invoke-WebRequest https://github.com/moriyama-dev/takumi-cache-check/releases/latest/download/takumi-cache-check.zip -OutFile "$env:TEMP\takumi-cache-check.zip"; Remove-Item "$HOME\takumi-cache-check" -Recurse -Force -ErrorAction SilentlyContinue; Expand-Archive "$env:TEMP\takumi-cache-check.zip" "$HOME\takumi-cache-check"
```

初回だけ、上の手順 4 と同じようにフォルダーを読み込みます。

## 権限とプライバシー

通信する相手は、確認しているサイトだけです。利用状況の分析はせず、開発者にも何も送りません。Cloudflare のトークンを入力する必要もありません。詳しくは [PRIVACY.md](PRIVACY.md)（英語）にあります。

| 権限                                          | 使い道                                                               |
| --------------------------------------------- | -------------------------------------------------------------------- |
| `activeTab`、`scripting`                      | ボタンを押したときに、開いているページを確認する                     |
| `webRequest` と、自分で追加したサイトへの許可 | オンにしたサイトで、ツールバーのボタンに出すために応答ヘッダーを読む |
| `storage`                                     | タブごとの最後の読み込み結果を、ブラウザーを閉じるまで覚えておく     |

## 知っておいてほしいこと

- 確認は、本物のリクエストです。まだキャッシュされていないページは、訪問者が来たときと同じように、確認したことでキャッシュに入る場合があります。
- Cloudflare のキャッシュは、データセンターごとに別々です。表示されるのは、自分に一番近いところの状態です。
- HTTP 認証のあるページや、訪問者にセキュリティ確認を出すサイトは、この方法では判断できません。そのときは、そう表示します。

## 開発

Node.js 22.18 以降が必要です。

```sh
npm install
npm run build       # dist/ を作る（「パッケージ化されていない拡張機能を読み込む」で読み込む）
npm run typecheck
npm run lint
npm test            # 単体テスト
npm run e2e         # 本物のブラウザーで試す。CHROME_PATH に実行ファイルを指定する
npm run zip         # release/takumi-cache-check-<version>.zip
```

通しのテストは、Cloudflare の代わりをする小さなサーバーを 127.0.0.1 に立てて行います。`test/browsers/browsers.sh test` は、ネットワークなしの Docker コンテナの中で、製品版の Chrome と Edge をウィンドウつきで動かして試します。Ubuntu で Docker を使わずに動かすときは、`E2E_NO_SANDBOX=1` が必要な場合があります。

`scripts/e2e-wordpress.mjs` は、本物の Takumi Edge Cache プラグインを入れた WordPress で、パージのボタンを試します。

## ライセンス

[MIT](LICENSE)

Cloudflare は Cloudflare, Inc. の商標です。このプロジェクトは Cloudflare とは関係ありません。
