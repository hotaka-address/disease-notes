# パス辞書

疾患・症候ごとに、救急・入院で「すること・検査」をまとめるノート（Safari ウェブアプリ）。iPhone / iPad / Mac で動きます。

- 記事ごとに「救急・入院当日・入院中・退院前」などのタブ（必要なものだけ）
- 書式は 大見出し・小見出し・番号付き/点の箇条書き・太字・下線 だけ
- 画像を小さく横並びで貼り、一言コメントを付けられる
- 「区分：項目、項目」の行は区分名を左にそろえて表示
- 検査項目の並べ替え：見出しの中で並べ替えボタンを押すと、血算・凝固・生化…の順に組み直す（名前は書いたまま。辞書にない名前は「その他」。設定で読み替えを登録できる）
- 写真から検査項目を読み取る：Gemini で項目名だけを書き出す（値は書かない。送る前に切り抜き）
- 見出しの目次、全記事をまたいだ検索（記事の別名でも引ける）、`[[記事名]]` で記事どうしのリンク
- 同期：GitHub の非公開リポジトリへ、端末内で AES-GCM 暗号化してから保存

## はじめての設定（全端末で同じ内容を入力）

1. **データ用リポジトリ**：GitHub の非公開リポジトリ（`disease-notes-data`）
2. **トークン**：<https://github.com/settings/personal-access-tokens/new> で Fine-grained token を作成
   - Repository access → *Only select repositories* → データ用リポジトリだけ
   - Permissions → Repository permissions → **Contents: Read and write**
3. **Gemini APIキー**：<https://aistudio.google.com/apikey>
4. 一覧の左下の設定ボタンから、ユーザー名・リポジトリ名・トークン・暗号化パスワード・Gemini APIキーを入力して「保存」

暗号化パスワードを忘れるとデータは復元できません。

## ホーム画面への追加

- iPhone / iPad：Safari で開く → 共有 → 「ホーム画面に追加」
- Mac：Safari で開く → ファイル → 「Dock に追加」
