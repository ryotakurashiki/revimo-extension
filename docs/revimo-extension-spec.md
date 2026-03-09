# Revimo Chrome Extension 仕様書

## 概要

対象OTAの口コミ管理画面の各口コミカードに「Generate Reply with Revimo」ボタンを注入し、押下時に口コミ情報を抽出してRevimoのGenerate Replyタブに自動入力するChrome拡張機能。

---

## 対象OTA

- Booking.com
- Agoda
- Trip.com
- Expedia
- Google Map
- 他OTAは今後追加予定

---

## 技術スタック

- Chrome Extension Manifest V3
- TypeScript
- Vite（ビルドツール）

---

## プロジェクト構成

```
revimo-extension/
  src/
    content/
      booking.ts       Booking.com用 ボタン注入・DOM抽出スクリプト
      agoda.ts         Agoda用 ボタン注入・DOM抽出スクリプト
      trip.ts          Trip.com用 ボタン注入・DOM抽出スクリプト
      expedia.ts       Expedia用 ボタン注入・DOM抽出スクリプト
      google.ts        Google Map用 ボタン注入・DOM抽出スクリプト
    background/
      service-worker.ts  タブ操作・storage管理
  manifest.json
  vite.config.ts
```

popup は不要。

---

## フロー

```
1. スタッフが対象OTAの口コミ管理画面を開く
2. content scriptが口コミカードに「Generate Reply with Revimo」ボタンを注入
3. スタッフがボタンを押す
4. そのカード内のDOMから以下を抽出：
   - reviewText
   - rating
   - guestName
   - nationality
   - roomType
   - nights
   - reviewDate
   - ota（固定値。対応OTA一覧を参照）
5. chrome.storage.localに保存
6. RevimoのURLを新規タブで自動オープン
7. Revimo側content scriptがページロード時にchrome.storage.localを確認
8. データがあれば sessionStorage に `revimoInput` を保存
9. `window.dispatchEvent(new CustomEvent("revimo:input", ...))` でRevimoアプリに通知
10. chrome.storage.localから `revimoInput` を削除
```

---

## ボタン注入の仕様

- 各口コミカードに1つずつボタンを注入
- ボタンのラベル：「Generate Reply with Revimo」
- スタイル：Revimoのブランドカラー（#6366f1）に合わせたボタン。既存UIに馴染む程度のサイズ
- 口コミカードが動的にロードされる場合（無限スクロール等）は MutationObserver で監視して随時注入

---

## 抽出項目

| フィールド | 取得元 | 備考 |
|---|---|---|
| ota | 固定値 | "Booking.com" |
| reviewText | DOM | 取得できない場合はnull |
| rating | DOM | Booking.comのスケールから10点満点に変換 |
| guestName | DOM | 取得できない場合はnull |
| nationality | DOM | 取得できない場合はnull |
| roomType | DOM | 取得できない場合はnull |
| nights | DOM | 取得できない場合はnull |
| reviewDate | DOM | 取得できない場合はnull（YYYY-MM-DD形式に変換） |

### DOM抽出について

DOM構造はBooking.comのアップデートで変わる可能性があるため、以下の方針で実装する。

- セレクタは定数としてまとめて管理（変更時に1箇所だけ修正できるように）
- 各フィールドの抽出は個別のtry-catchで囲い、1つ失敗しても他のフィールドに影響しない
- 取得できなかったフィールドはnullとしてRevimoに渡す（Revimo側で空欄表示）
- 参考HTMLは `docs/examples/expamle-booking.html` を使用する

実装時はClaude Codeに実際のDOMを渡してセレクタを特定する。

### Agoda抽出仕様

Agodaでは `data-testid` を優先して抽出する。

| フィールド | 取得元 | 備考 |
|---|---|---|
| ota | 固定値 | "Agoda" |
| reviewText | `review-title` + `review-text` | どちらか欠ける場合は取得できた方のみ |
| rating | `review-score` | 文字列を数値化（小数対応） |
| guestName | `reviewer-name` | 取得できない場合はnull |
| nationality | `reviewer-country-name` | 取得できない場合はnull |
| roomType | `room-type` | 取得できない場合はnull |
| nights | `length-of-stay` | 括弧内の数値を抽出（`night` / `đêm`） |
| reviewDate | 操作日 | Agoda画面から投稿日（日付）を安定取得できないため、ボタン押下日の `YYYY-MM-DD` を設定 |

- 参考HTMLは `docs/examples/agoda-en.html` と `docs/examples/agoda-vn.html` を使用する

### Trip.com抽出仕様

Trip.comではカード単位のDOMから抽出する。レビュー本文は原文優先で取得する。

| フィールド | 取得元 | 備考 |
|---|---|---|
| ota | 固定値 | "Trip.com" |
| reviewText | レビュー本文DOM | 抽出前に `Show original` / `Hiển thị bản gốc` を自動実行し、原文表示へ切替を試みる |
| rating | 総合スコアDOM | 文字列を数値化（小数対応） |
| guestName | ユーザー名DOM | 取得できない場合はnull |
| nationality | - | 現在は取得元が安定しないためnull |
| roomType | 部屋タイプDOM | 取得できない場合はnull |
| nights | - | 現在は取得元が安定しないためnull |
| reviewDate | 投稿日DOM | EN/VN表記を `YYYY-MM-DD` に変換 |

- reviewDateは以下フォーマットを想定して変換する
  - EN: `Posted on: 15:43:36, Feb 1, 2026`
  - VN: `Đăng vào: 12:06:22, 8 thg 3, 2026`
- 参考HTMLは `docs/examples/trip-en.html` と `docs/examples/trip-vn.html` を使用する

### Expedia抽出仕様

Expediaではカード単位のDOMから抽出する。

| フィールド | 取得元 | 備考 |
|---|---|---|
| ota | 固定値 | "Expedia" |
| reviewText | `uitk-expando-peek` 内本文DOM | 取得できない場合はnull |
| rating | `x/10` 形式のスコアDOM | 数値化して保存 |
| guestName | カード先頭のゲスト名DOM | 取得できない場合はnull |
| nationality | - | 現在は取得元が安定しないためnull |
| roomType | - | 現在は取得元が安定しないためnull |
| nights | 滞在期間DOM | EN/VNの滞在レンジから泊数を計算 |
| reviewDate | 投稿日DOM | EN/VN表記を `YYYY-MM-DD` に変換 |

- reviewDateは以下フォーマットを想定して変換する
  - EN: `Posted Feb 22, 2026`
  - VN: `Gửi vào Jul 12, 2025`
- 動作対象URL: `https://apps.expediapartnercentral.com/supply/reviews/post-stay-reviews*`
- 参考HTMLは `docs/examples/expedia-en.html` と `docs/examples/expedia-vn.html` を使用する

### Google Map抽出仕様

Google Mapではレビュー一覧のiframe内DOMからカード単位で抽出する。
`www.google.com/search?` ページ内で「Read reviews」を押したときに動的表示される iframe を対象とする。

| フィールド | 取得元 | 備考 |
|---|---|---|
| ota | 固定値 | "Google Map" |
| reviewText | `PBWx0c`（全文）優先 | 取得できない場合は `lvvS4b`（省略表示）を使用 |
| rating | `aria-label` | Googleは5点満点のため、抽出値を2倍して10点満点換算で保存 |
| guestName | レビュアー名DOM | 取得できない場合はnull |
| nationality | - | 現在は取得元が安定しないためnull |
| roomType | - | 現在は取得元が安定しないためnull |
| nights | - | 現在は取得元が安定しないためnull |
| reviewDate | 投稿日DOM | 絶対日付/相対日付を `YYYY-MM-DD` に変換 |

- 動作対象URL: `https://www.google.com/local/business/*/customers/reviews*`（iframe内）
- reviewDateは以下フォーマットを想定して変換する
  - EN絶対日付: `5 Dec 2024`, `Dec 5, 2024`
  - VN絶対日付: `5 thg 12, 2024`
  - EN相対日付: `x days ago`, `x weeks ago`, `x months ago`, `x years ago`
  - VN相対日付: `x ngày trước`, `x tuần trước`, `x tháng trước`, `x năm trước`
- 参考HTMLは `docs/examples/google-search-en.html` と `docs/examples/google-search-vn.html` を使用する

---

## chrome.storage.localのデータ構造

```typescript
interface RevimoInput {
  ota: string;
  reviewText: string | null;
  rating: number | null;
  guestName: string | null;
  nationality: string | null;
  roomType: string | null;
  nights: number | null;
  reviewDate: string | null; // YYYY-MM-DD
}
```

---

## Revimo側の改修（revimo-appに追加）

Revimo側は、拡張機能のcontent scriptがブリッジとして動作する。
revimo-app本体は以下2経路で入力データを受け取ること。

- 初期読み込み時：`sessionStorage.getItem("revimoInput")`
- 追加入力通知時：`window` の `"revimo:input"` イベント

拡張機能側（Revimoページ上で動く content script）は以下を実行する：

```typescript
chrome.storage.local.get("revimoInput", (result) => {
  if (!result.revimoInput) return;

  // Reactマウント前でも拾えるように保持
  sessionStorage.setItem("revimoInput", JSON.stringify(result.revimoInput));

  // すでに起動済みの画面にも通知
  window.dispatchEvent(
    new CustomEvent("revimo:input", { detail: result.revimoInput })
  );

  // 一度取り込んだデータは削除
  chrome.storage.local.remove("revimoInput");
});
```

---

## 今後の拡張

- （必要に応じて）追加OTA対応

OTAごとにcontent scriptを追加する構成のため、拡張は容易。
