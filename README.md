# Haisin

Discord のスラッシュコマンドで RSS/Atom フィードを管理し、定期的に新着記事を配信する Cloudflare Worker アプリケーションです。

## 機能

- `/feed` コマンドで RSS/Atom フィードの追加・削除・一覧表示
- 15分ごとに自動で新着記事をチェック
- チャンネルごとにフィードを管理
- HTTP ETag と Last-Modified による効率的なキャッシュ
- RSS 2.0 と Atom 1.0 の両方に対応

## セットアップ

### 1. 必要なもの

- Cloudflare アカウント
- Discord アプリケーション（Bot）
- Node.js 18以上

### 2. Discord Bot の準備

1. [Discord Developer Portal](https://discord.com/developers/applications) でアプリケーションを作成
2. Bot セクションで Bot を作成し、Token を取得
3. General Information から Public Key を取得
4. Bot を招待する際の権限：
   - `Send Messages`
   - `Use Slash Commands`

### 3. プロジェクトのセットアップ

```bash
# 依存関係のインストール
npm install

# Cloudflare KV Namespace の作成
wrangler kv:namespace create RSS_STATE

# wrangler.toml の KV namespace ID を更新
# [[kv_namespaces]]
# binding = "RSS_STATE"
# id = "作成されたID"
```

### 4. 環境変数の設定

```bash
# Discord の認証情報を設定
wrangler secret put DISCORD_PUBLIC_KEY
wrangler secret put DISCORD_BOT_TOKEN
```

### 5. Discord にスラッシュコマンドを登録

Discord Developer Portal で以下のコマンドを登録：

```json
{
  "name": "feed",
  "description": "RSS/Atom フィードを管理",
  "options": [
    {
      "name": "arg",
      "description": "コマンド引数（URL、rm、list、help）",
      "type": 3,
      "required": false
    }
  ]
}
```

### 6. デプロイ

```bash
# 開発環境で動作確認
npm run dev

# 本番環境にデプロイ
npm run deploy
```

### 7. Discord Interactions Endpoint URL の設定

デプロイ後、Worker の URL を Discord アプリケーションの Interactions Endpoint URL に設定します。

例：`https://haisin.YOUR-SUBDOMAIN.workers.dev`

## 使い方

### フィードを追加

```
/feed https://example.com/rss.xml
```

コマンドを実行したチャンネルにフィードが紐付けられます。

### フィードを削除

URL、ID、またはタイトルで削除できます：

```
/feed rm https://example.com/rss.xml
/feed rm abc123def4
/feed rm Example Feed
```

### フィード一覧を表示

```
/feed
```

現在のチャンネルに登録されているフィードを表示します。

### ヘルプを表示

```
/feed help
```

## 設定

`wrangler.toml` で以下の設定が可能：

```toml
[vars]
MAX_POSTS_PER_FEED = "5"      # 1回の巡回で投稿する最大記事数
```

Cron スケジュールの変更：

```toml
[triggers]
crons = ["*/15 * * * *"]  # 15分ごと（デフォルト）
```

## アーキテクチャ

### データ構造

KV ストレージを使用してフィード情報を管理：

- `feeds:list` - 全フィードIDのリスト
- `channel:<channelId>:feeds` - チャンネルごとのフィードIDリスト
- `feed:<feedId>:meta` - フィードのメタデータ
- `idx:channel:<channelId>:url:<hash>` - URL インデックス
- `idx:channel:<channelId>:title:<normalized>` - タイトルインデックス

### モジュール構成

```
src/
  index.ts      # メインエントリーポイント
  discord.ts    # Discord API 関連
  feeds.ts      # フィード管理コマンド
  kv.ts         # KV ストレージ操作
  poller.ts     # 定期巡回処理
  rss.ts        # RSS/Atom パーサー
  util.ts       # ユーティリティ関数
  types.ts      # TypeScript 型定義
```

## トラブルシューティング

### フィードが追加できない

- URL が正しい形式（http:// または https://）か確認
- 同じチャンネルに同じ URL のフィードが既に登録されていないか確認

### 新着記事が配信されない

- Bot に `Send Messages` 権限があるか確認
- フィードの URL が有効か確認
- `wrangler tail` でログを確認

### Discord の署名検証エラー

- `DISCORD_PUBLIC_KEY` が正しく設定されているか確認
- Interactions Endpoint URL が正しいか確認

## 開発

```bash
# 開発サーバーの起動
npm run dev

# ログの確認
npm run tail

# TypeScript の型チェック
npx tsc --noEmit
```

## ライセンス

MIT

## 貢献

Issue や Pull Request は歓迎です。