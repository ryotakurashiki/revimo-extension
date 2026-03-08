# Revimo Chrome Extension 仕様書

## 概要

Booking.comの口コミ管理画面の各口コミカードに「Generate Reply with Revimo」ボタンを注入し、押下時に口コミ情報を抽出してRevimoのGenerate Replyタブに自動入力するChrome拡張機能。

---

## 対象OTA

- Booking.com（第一弾）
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
    background/
      service-worker.ts  タブ操作・storage管理
  manifest.json
  vite.config.ts
```

popup は不要。

---

## フロー

```
1. スタッフがBooking.comの口コミ管理画面を開く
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
   - ota（固定値 "Booking.com"）
5. chrome.storage.localに保存
6. RevimoのURLを新規タブで自動オープン
7. Revimo側がページロード時にchrome.storage.localを確認
8. データがあればGenerate Replyタブをアクティブにしてstateにセット
9. chrome.storage.localから削除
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

実装時はClaude Codeに実際のDOMを渡してセレクタを特定する。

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

Generate Replyタブのページロード時に以下を追加：

```typescript
// chrome.storage.localからデータを読み取ってstateにセット
// 拡張機能がインストールされていない場合はスキップ
if (typeof chrome !== "undefined" && chrome.storage) {
  chrome.storage.local.get("revimoInput", (result) => {
    if (result.revimoInput) {
      // 各フィールドをstateにセット
      chrome.storage.local.remove("revimoInput");
    }
  });
}
```

---

## 今後の拡張

- Agoda対応
- Expedia対応
- Trip.com対応
- Google Map対応

OTAごとにcontent scriptを追加する構成のため、拡張は容易。
