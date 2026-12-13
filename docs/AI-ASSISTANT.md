# MyPad AI 助教與貼文 API

雲端版 v0.2.87（Windows 工具 0.1.18）、本機版 v1.0.34 和板橋國小版 v1.0.16 均提供以下功能。請先更新看板，重新整理後再以教師身分開啟。

## 第一次試用

1. 以老師身分進入自己的測試看板，選 **設定 → 看板工具 → AI 助教**。
2. 先選 **匯入 → 載入範例 → 預覽貼文**。這一步不需要金鑰，也不會送出貼文。
3. 逐篇調整標題、內文、欄位與卡片顏色。展開「排程、地圖圖釘與連結」可輸入台北時間、經緯度、地名、圖釘顏色或網址。清空時間可取消該時間限制。清空地名和兩個座標可移除圖釘。
4. 確認後按「確認發布」。在地圖版面可選取已設定位置的圖釘。指定未來時間的貼文會等到時間才對學生顯示。
5. 到 **紀錄 → 整批撤回** 可將該批移至自己的回收區。若有貼文已修改、被隱藏、已刪除或收到留言與反應，整批撤回會停止，請逐篇確認。教師可查看自己在看板最近 100 筆操作中的最新 30 筆助教紀錄。

### 我平常直接用 ChatGPT 或 Gemini 網頁

在「生成貼文」輸入主題、指定篇數，再按「複製提示詞」。把提示詞貼入您慣用的 AI，取得 JSON 回覆後貼入「匯入」。不必提供看板網址、帳號或金鑰。可試用下面的主題。

> 請設計三篇適合國小五年級的臺灣港口走讀活動，分別介紹基隆港、臺中港、高雄港。附上三色地圖圖釘，每篇留一道讓學生觀察地形的問題。

### 我想在 MyPad 裡直接生成

在「生成貼文」選擇 Google Gemini 或 OpenAI，輸入該服務的 **模型 API 金鑰**，再按「生成並預覽」。可在「指定模型」更改名稱。服務用量由供應商計算，請先確認帳號權限與費用。

MyPad 會將教學需求、篇數和固定格式指令送給所選服務。金鑰經 MyPad 後端傳給所選服務，只用於這次生成。系統不自動傳送看板內容、學生資料、名單或附件。請勿在需求中輸入個資，發布前請核對事實、時間與地圖座標。離開視窗後，尚未發布的本地預覽不會保存。

模型端採用 [OpenAI Responses API](https://developers.openai.com/api/docs/guides/text) 與 [Gemini generateContent](https://ai.google.dev/api/generate-content)。如連線逾時可關閉視窗。已送至供應商的請求仍可能計費。若發布未獲確認，先到紀錄確認結果，再決定是否重試。

## 我要讓外部工具直接送稿

看板擁有者在 **AI 助教 → API 串接** 取得串接網址並產生 **看板金鑰**。這把金鑰只交給可信任的串接程式。請勿放進 AI 對話、網址、公開檔案、網頁前端或程式碼庫。每板同時一把，有效七天，重發會立即取代前一把。撤銷後既有貼文和待審草稿仍保留。兩個 Windows 版本的授權不隨可攜備份移轉。

- **送審模式（預設）**　可查詢授權看板名稱與可見欄位，送出的新貼文會留在「收件匣」。每板最多八批待審草稿。擁有者按收件匣分頁可重新讀取，預覽後可修改、發布或捨棄。
- **直接發布模式**　需另行選取並確認。持有者能以看板擁有者的名義發文、新增欄位，並修改同一把金鑰發布且尚未收到互動或人工修改的貼文。請只在信任的環境使用。
- 兩種模式均無讀取學生、貼文、附件、其他看板或刪除內容的工具。外部請求每分鐘上限 30 次，單機版採該服務共用計數，雲端版採每份授權的短期快取計數。

### 以 JSON 串接

用 POST 傳送 `Content-Type: application/json`。從工具複製完整網址。雲端版使用原部署的 `/exec`，需允許串接端存取該部署。單機版使用老師電腦上的 `127.0.0.1` 與實際服務連接埠，MyPad 服務需保持啟動。外部 API 只接受從老師電腦發出的本機程式請求，不能從其他裝置直接呼叫單機版。不要關閉 HTTPS 憑證驗證。

請先用 `list_boards` 核對看板與模式，再用 `list_sections` 取得正確的 `sectionId`。下列範例使用 Node.js 24，從環境變數取得串接資訊，限定送審模式。範例只需存為專案根目錄下的 `try-ai.mjs`，執行 `node --use-system-ca try-ai.mjs`。

```js
import { randomUUID } from 'node:crypto';
import { send } from './tools/mypad-mcp.mjs';
const { MYPAD_API_URL, MYPAD_API_KEY } = process.env;
async function call(action, args, requestId) {
  const result = await send(MYPAD_API_URL, MYPAD_API_KEY, {action, args, requestId});
  if (result.isError) throw Error(result.content[0].text);
  return JSON.parse(result.content[0].text);
}
const { boards } = await call('list_boards');
if (boards[0].mode !== 'draft') throw Error('請先選擇送審模式');
const { sections } = await call('list_sections');
if (!sections.length) throw Error('請先新增可見欄位');
const requestId = randomUUID();
console.log(requestId);
const post = {
  sectionId: sections[0].id,
  title: '臺北車站觀察',
  body: '哪些交通系統在這裡交會？',
  color: 'mint',
  mapPin: {lat:25.0478, lng:121.517, label:'臺北車站', color:'teal'}
};
console.log(await call('create_posts', { posts:[post] }, requestId));
```

原始 HTTP 的請求內容如下。實際金鑰應由串接程式在送出時加入。

```json
{
  "key": "由程式從安全設定帶入",
  "action": "create_post",
  "requestId": "class-activity-000001",
  "args": {
    "sectionId": "請換成實際欄位識別碼",
    "title": "走讀任務",
    "body": "請記錄一個你觀察到的現象。",
    "publishAt": "2032-05-01T09:00",
    "hideAt": "2032-05-01T15:00"
  }
}
```

| action | args 及用途 |
| --- | --- |
| list_boards | 取得唯一授權看板的標題及模式 |
| list_sections | 取得可見欄位的 id 和 name |
| create_post | 一篇貼文 |
| create_posts | `{"posts":[...]}`，每批 1 至 20 篇 |
| create_section | `{"name":"觀察紀錄"}`，直接模式 |
| update_post | postId、baseRevision 及要更改的 title、body、sectionId、color、links，直接模式 |
| schedule_post | postId、baseRevision 及 publishAt 或 hideAt，null 可解除該時間，直接模式 |
| set_map_pin | postId、baseRevision 及 mapPin，null 可移除，直接模式 |

- 新貼文用 sectionId 或唯一的 section 名稱選擇可見欄位。標題 title 最多 120 字，內文 body 最多 10,000 字。內文、連結、圖釘至少要有一項。links 為網址陣列。單批 JSON 最多 64,000 字，完整外部請求最多 68,000 字。
- color 可用 ink、white、rose、amber、mint、blue、violet。mapPin 需要數值 lat、lng，選填 label 與 color。圖釘色可用 coral、orange、gold、green、teal、blue、purple、pink。
- 時間用 ISO 8601，未附時區視為台北時間。每次寫入使用新的 requestId，限 12 至 80 個英數字、底線或連字號。連線中斷請使用完全相同的請求與識別碼重試，近期紀錄會傳回原結果。超過 100 筆紀錄請先人工確認。
- 回覆先檢查 ok。成功時 value.status 的 awaiting_review 表示待審，published 表示已保存並按排程顯示。直接發布回傳的 posts 內有 id 與 revision，修改時分別用作 postId 與 baseRevision。失敗時查看 error.code 和 error.message。

## MCP 轉接器

[tools/mypad-mcp.mjs](../tools/mypad-mcp.mjs) 提供同一組八項工具。連接前請先將 `MYPAD_API_URL` 和 `MYPAD_API_KEY` 設定在啟動程式的環境變數或祕密管理器中。

- 支援本機 stdio 的客戶端可啟動 `node --use-system-ca tools/mypad-mcp.mjs`，工作目錄設為專案根目錄。也可把檔名換成絕對路徑。
- 使用 HTTP 時另設 `MYPAD_MCP_SECRET`，採獨立且隨機的 32 至 128 個英數字、底線或連字號。執行 `node --use-system-ca tools/mypad-mcp.mjs --http`。服務只在 `http://127.0.0.1:43190/mcp` 接受帶 Bearer 驗證的 JSON POST。禁止把原始看板金鑰當作 MCP 通行碼。
- 轉接器不自動連上雲端聊天帳號。若客戶端只支援遠端 MCP，需要另設符合其身分驗證要求的 HTTPS 服務，並由管理員設定授權。請勿將老師電腦的本機服務直接公開到外網。可查閱 [ChatGPT 自訂 MCP](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) 和 [Gemini 自訂連線](https://support.google.com/gemini/answer/17209137) 的適用限制。

### 開發驗證

先執行 `npm run build`，再執行 `node --test test/ai-*.test.mjs` 或 `npm test`。測試使用模擬模型回覆、隔離的 Apps Script 測試環境或暫存 SQLite。Google 正式部署的驗收範圍另見當版交接手冊。本次未使用付費模型或外部聊天帳號，學生真人跨裝置測試略過。
