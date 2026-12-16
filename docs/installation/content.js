/* 純本機的教學內容；不讀取帳號、金鑰或看板資料。兩套樣式共用此檔。 */
const RELEASE =
  "https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.28";
const DOWNLOAD =
  "https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.28/";
const GUIDE = "https://coollinyoung.github.io/pcps-mypad-standalone/installation/";

const external = (href, text, cls = "") =>
  `<a class="${cls}" href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`;
const steps = (items) =>
  `<ol class="steps">${items.map(([title, text]) => `<li><div><b>${title}</b><p>${text}</p></div></li>`).join("")}</ol>`;
const note = (text) => `<div class="note">${text}</div>`;
const shot = (file, caption, pins = [], crop = "") =>
  `<figure class="screen-figure"><button class="screen" data-image="${file}" aria-label="放大操作畫面：${caption}"><img src="assets/${file}" alt="${caption}">${pins.map(([x, y, n]) => `<span class="pin" style="--x:${x}%;--y:${y}%" aria-hidden="true">${n}</span>`).join("")}</button><figcaption>${caption} · 點圖可放大，Esc 返回</figcaption></figure>`;
const split = (left, right, cls = "") =>
  `<div class="split ${cls}"><div>${left}</div>${right}</div>`;
const section = (chapter, title, lead, body, extra = {}) => ({
  chapter,
  title,
  lead,
  body,
  ...extra,
});
const qr = `<div class="qr-block"><button class="qr-button" data-qr aria-label="放大安裝教學 QR 碼"><img src="assets/guide-qr.svg" alt="安裝簡報公開網址 QR 碼"></button><p>掃碼帶走這份教學<br>兩種配色・線上觀看・離線下載<br><b>點擊 QR 碼可放大投影</b></p></div>`;
const SLIDES = [
  section(
    "開始",
    "讓每個想法，<br><em>在課堂相遇。</em>",
    "",
    split(
      `<p class="eyebrow">PCPS MyPad / Windows 11</p><h1>讓每個想法，<br><em>在課堂相遇。</em></h1><p class="intro">從安裝到第一堂共學課。<br>板橋國小專用，新北教育帳號登入。</p>${qr}<span class="edition">v1.0.28 正式版　／　2026.12.14</span>`,
      `<div class="cover-art" aria-label="共學牆版型示意"><p class="label">MY TEACHING SPACE</p><div class="mini-title">今天，我們一起探索。</div><div class="mini-board"><div class="mini-column">觀察與提問<div class="mini-post">一個問題，<br>打開新的世界。<small>留下你的第一個想法</small></div></div><div class="mini-column">我們的發現<div class="mini-post">讓不同觀點<br>彼此連結。<small>傾聽・回應・一起學習</small></div></div></div><div class="stamp">Windows 電腦安裝<br>學生用瀏覽器加入</div></div>`,
    ),
    { cover: true },
  ),

  section(
    "開始",
    "四個階段，走進共學課堂",
    "教師免填應用程式設定；官方登入仍由本人完成",
    split(
      steps([
        ["安裝桌面程式", "下載 → 安裝 → 點捷徑並信任 HTTPS"],
        ["用新北帳號建立空間", "首次教師認領；舊帳號另走核對轉換"],
        ["邀請學生、開始教學", "裝置信任 → 分享 QR 與代碼 → 投稿互動"],
        ["備份、換機與派送", "完整 ZIP 帶走資料，資訊組統一安裝"],
      ]),
      '<div class="diagram"><p class="label">課前準備</p><ul class="checklist"><li>Windows 11 x64 教師電腦</li><li>可登入的新北教育帳號</li><li>可互連的校園網路／Wi-Fi</li><li>一台學生測試裝置</li></ul></div>',
    ),
  ),
  section(
    "開始",
    "資料在教師電腦，學生用瀏覽器加入",
    "教師電腦保持喚醒並開啟 MyPad，官方登入需要網際網路",
    '<div class="flow"><div class="node"><span class="symbol">▣</span><b>教師電腦</b><p>MyPad + SQLite<br>課程、附件與背景</p></div><span class="arrow">⇄</span><div class="node"><span class="symbol">⌘</span><b>校園網路</b><p>HTTPS / TCP 43120<br>先完成裝置信任</p></div><span class="arrow">⇄</span><div class="node"><span class="symbol">▤</span><b>學生瀏覽器</b><p>自己的新北帳號<br>加入課程及互動</p></div></div>',
  ),
  section(
    "安裝",
    "01　下載同一版本的安裝程式",
    "v1.0.28 正式版；更新保留課程與設定",
    split(
      steps([
        ["開啟 Release", "下載 Windows x64 EXE 與 SHA256SUMS.txt。"],
        [
          "核對版本與校驗碼",
          "檔名含 1.0.28；資訊組可協助核對 SHA-256。",
        ],
        ["執行安裝", "一般安裝保留資料；更新前自動備份，不要先解除安裝。"],
      ]),
      '<div class="diagram"><p class="label">官方下載</p><h3>先安裝，再開啟教學空間</h3><div class="actions">' +
        external(RELEASE, "開啟 Release ↗", "button") +
        "</div></div>",
    ),
  ),
  section(
    "安裝",
    "02　點桌面捷徑，開啟 MyPad",
    "安裝結束不自動啟動，請由教師自己的 Windows 帳號開啟",
    split(
      steps([
        ["點桌面捷徑", "開啟「板橋國小 MyPad」。"],
        ["首次進入管理畫面", "看到「使用新北帳號建立教學空間」。"],
        ["日後一鍵使用", "已有空間時開啟「我的看板」，選擇要授課的課程。"],
      ]),
      shot("desktop-ntpc-only.png", "既有管理介面範例；位址為範例", [
        [46, 36, 1],
      ]),
    ),
  ),
  section(
    "HTTPS",
    "03　信任教師電腦的 HTTPS 憑證",
    "首次做一次；重新啟動與一般更新沿用原憑證",
    split(
      steps([
        ["開啟桌面「HTTPS 連線」", "確認版本為 v1.0.28，查看公開憑證指紋。"],
        ["本人確認信任", "按「信任此電腦的 HTTPS 憑證」，核對 Windows 提示後確認。"],
        ["開啟看板", "顯示已信任後，使用 HTTPS 網址，確認瀏覽器沒有憑證警告。"],
      ]),
      '<div class="diagram"><p class="label">HTTPS CONNECTION</p><h3>每台電腦，自己的憑證</h3><p>信任僅加入目前 Windows 使用者。憑證私鑰保留在老師電腦，不隨課程 ZIP 匯出。</p>' + note("若仍有警告，先核對網址與憑證，請資訊組協助；不要略過警告。") + '</div>',
    ),
  ),
  section(
    "HTTPS",
    "04　學生裝置也要完成憑證信任",
    "由資訊組統一協助；每台裝置首次加入前完成",
    split(
      steps([
        ["老師匯出公開憑證", "桌面「HTTPS 連線」→「匯出公開憑證 .cer」。"],
        ["透過校方管道分發", "核對 SHA-256 指紋後，由資訊組協助安裝至學生裝置。"],
        ["再開班級 QR 碼", "確認 HTTPS 無憑證警告，再用自己的新北帳號登入加入。"],
      ]),
      '<div class="diagram"><p class="label">DEVICE TRUST</p><h3>依裝置完成設定</h3><p><b>Windows</b>：目前使用者 → 受信任的根憑證授權單位。</p><p><b>iPhone／iPad</b>：安裝描述檔後，再啟用憑證完整信任。</p><p><b>Android</b>：由資訊組依機型安裝 CA 憑證。</p>' + note("只分發公開 .cer。老師電腦重設或換機後，學生需信任新憑證。") + '</div>',
    ),
  ),
  section(
    "安裝",
    "05　以新北教師帳號建立空間",
    "只在新北官方 HTTPS 頁面輸入帳號與密碼",
    split(
      steps([
        ["從桌面程式開始", "按「使用新北帳號建立教學空間」。"],
        [
          "本人完成官方驗證",
          "核對 openid.ntpc.edu.tw，在新開的同一分頁完成教師登入與授權。",
        ],
        ["返回 MyPad", "取得官方教師資格後建立空間；若逾時，關閉失敗分頁並從桌面重新開始。"],
      ]),
      shot("desktop-ntpc-only.png", "按鈕 1 開啟官方驗證；不代填登入資料", [
        [46, 36, 1],
      ]),
    ),
  ),
  section(
    "安裝",
    "更新沿用課程，重設才全新開始",
    "首次升級直接執行新版安裝器，不要先解除安裝",
    split(
      steps([
        ["更新前結束授課", "確認投稿完成，再結束 MyPad；安裝器會自動備份。"],
        [
          "一般更新保留資料",
          "不勾選重設，即可沿用原課程、附件與有效登入設定。",
        ],
        [
          "更新後核對課程",
          "使用原新北身分；未綁定者由管理程式完成舊帳號轉換。",
        ],
      ]),
      '<div class="diagram"><p class="label">資料是否保留</p><ul class="checklist"><li>平常關閉再開啟：保留</li><li>一般更新：保留並先備份</li><li>明確重設／移除：清除本機資料</li><li>外部 ZIP 與 Drive 備份：保留，由您決定是否匯入</li></ul></div>',
    ),
  ),
  section(
    "資訊組",
    "資訊組派送，教師不用填設定",
    "先在一台校內電腦驗收，再擴大部署",
    split(
      steps([
        [
          "準備同版安裝檔",
          "由資訊組準備同版本安裝程式與派送腳本。",
        ],
        ["安排維護時段", "先備份、結束 MyPad；腳本在程式使用中會拒絕派送。"],
        ["管理員執行安裝", "一般更新保留各教師資料並先備份；請安排所有教師結束授課。"],
      ]),
      '<div class="diagram"><p class="label">派送前要知道</p><p>不同 Windows 使用者有自己的資料；相同帳號共用教學空間。</p><p>派送程式，不派送教師資料庫、登入狀態或備份。</p></div>',
    ),
  ),
  section(
    "連線",
    "讓學生連到正確的教師電腦",
    "網卡、防火牆與 Wi-Fi 隔離由資訊組協助確認",
    split(
      steps([
        ["選擇授課網路", "使用與學生相同、可互連的校園網路／Wi-Fi。"],
        [
          "分享管理頁顯示的位址",
          "使用實際 IP 與連接埠；不能把 localhost 給另一台裝置。",
        ],
        [
          "從另一台裝置開啟",
          "無法連線時先檢查 TCP 43120、VLAN 及 Wi-Fi 裝置隔離。",
        ],
      ]),
      '<div class="diagram"><p class="label">網址範例</p><h3>https://192.168.10.20:43120/</h3><p>這是說明用位址，請以您電腦畫面顯示的網址為準。</p>' +
        note("IP 改變後重新分享網址和 QR，課程資料不會因此消失。") +
        "</div>",
    ),
  ),
  section(
    "學生登入",
    "登入後，先到我的看板",
    "已加入的課程集中顯示，選擇今天要上的課",
    split(
      steps([
        ["用自己的新北帳號登入", "從主入口或班級 QR 碼開始，完成登入後先看課程清單。"],
        ["第一次加入課程", "按「加入看板」，輸入老師提供的六位班級代碼。"],
        ["選擇已加入的課程", "點選課程卡片進入，不需重填班級代碼。"],
        ["切換課程", "在「我的帳號」分開操作更改顯示名稱與登入帳號資訊。"],
      ]),
      shot("student-home.png", "模擬學生的獨立測試畫面；兩門已加入的課程"),
    ),
  ),
  section(
    "教學",
    "從功能表第一項開啟班級 QR 碼",
    "教師點齒輪 →「班級 QR 碼」，就能投影與下載",
    split(
      steps([
        ["打開齒輪主功能表", "選第一項「班級 QR 碼」。"],
        ["投影或分享", "全螢幕投影、下載圖片／PDF，將班級代碼交給學生。"],
        ["提醒學生登入加入", "未登入者先完成登入，再從「我的看板」加入或選擇課程。"],
      ]),
      shot("board-qr.png", "隔離課程示例 QR；請勿掃此圖加入正式課程", [
        [53, 25, 1],
        [53, 36, 2],
        [54, 81, 3],
      ]),
    ),
  ),
  section(
    "教學",
    "貼上網址，讓教材有辨識度",
    "既有貼文也會產生預覽，不必重新編輯",
    split(
      steps([
        ["貼入公開連結", "在貼文內文或「加入連結」貼上網址，保存貼文。"],
        ["自動載入封面卡", "網站有公開提供封面時，顯示圖片、標題及摘要。"],
        ["點卡片前往網站", "連結在另一分頁開啟，原課程保留。"],
      ]),
      shot(
        "board-previews-100.png",
        "真實公開 Arcade 網頁預覽；課程帳號為合成資料",
        [[11, 43, 1]],
      ),
    ),
  ),
  section(
    "教學",
    "文件也有封面，閱讀更直接",
    "PDF 顯示第一頁；其他文件顯示類型與檔名",
    split(
      steps([
        ["將附件上傳到貼文", "PDF、Word、Excel、PowerPoint 等沿用原附件流程。"],
        [
          "確認文件卡片",
          "不超過 20 MB 的 PDF 產生首頁縮圖；其他文件為類型封面。",
        ],
        ["點開閱讀或下載", "PDF 繼續支援放大、翻頁與縮放；原始檔案不被改寫。"],
      ]),
      shot("board-previews-100.png", "PDF 第一頁實際縮圖，不上傳第三方轉檔", [
        [31, 43, 1],
      ]),
    ),
  ),
  section(
    "教學",
    "右下角滑桿，決定一眼看見多少欄",
    "50%～150%，每格 5%；點百分比恢復 100%",
    split(
      steps([
        ["拖曳右下角滑桿", "向左縮小、向右放大，也可按減號／加號。"],
        ["選適合教室的比例", "1920×1080 的驗證畫面，75% 可完整容納六欄。"],
        ["重新整理仍保留", "同一分頁、同一看板記住比例；不影響其他師生。"],
      ]),
      shot("board-previews-75.png", "75% 六欄；PDF 與選單不跟著縮小", [
        [90, 97, 1],
        [97, 97, 2],
      ]),
    ),
  ),
  section(
    "教學",
    "學生第一次加入，完成三個動作",
    "iPad 或 MacBook 用 Safari，不必安裝 MyPad",
    split(
      steps([
        ["開啟教師分享的課程", "連上校園網路，掃班級 QR 碼或點連結。"],
        ["按新北教育帳號登入", "本人完成驗證，回到原分頁。"],
        [
          "輸入六位班級代碼",
          "首次加入後保存資格，日後同身分可在「我的看板」選課。",
        ],
      ]),
      '<div class="diagram"><p class="label">在 Safari 發布照片</p><p>點「裝置相機／選取照片」。若照片無法讀取，改選 JPG 或 PNG，再點「發布」。</p>' +
        note(
          "若出現憑證警告，請交由資訊組確認主機與校園憑證。",
        ) +
        "</div>",
    ),
  ),
  section(
    "教學",
    "第一次上課前，做一篇測試貼文",
    "發布後直接查看貼文，畫面不再出現白色長條",
    steps([
      ["學生投稿", "輸入標題與內容，附上小型 PDF 或圖片。"],
      ["教師檢視", "確認作者、附件與核准規則。若操作失敗，查看左下角提示，按「×」關閉。"],
      ["雙方重新整理", "貼文、留言、表情仍在；學生無法取得教師管理功能。"],
      [
        "留下校內驗收紀錄",
        "記錄裝置、瀏覽器、網路與結果，通過後再開始正式課程。",
      ],
    ]),
  ),
  section(
    "教學",
    "從功能表調整課堂設定",
    "點右上角的齒輪。左側圖示和文字各自對齊，長標題換行也容易找。",
    split(
      steps([
        ["功能開關", "可開放投稿、附件、留言或投票。留言網址附縮圖，點一下就能開啟。"],
        ["活動時間", "設定課堂活動的起訖時間，再用學生檢視確認。"],
        ["班級 QR 碼", "選第一項即可投影。手機可左右滑動切換分類。"],
      ]),
      shot("menu-aligned.png", "功能與設定中的圖示對齊示範"),
    ),
  ),
  section(
    "教學",
    "協同教師，明確授權給同一個人",
    "授權只適用於指定課程。授課教師和協同教師都能管理學生貼文。",
    steps([
      [
        "邀請教師加入指定課程",
        "對方先以新北教育帳號完成官方驗證，使用代碼加入。",
      ],
      ["原教師開啟「協同教師」", "從已加入課程、官方驗證為教師的名單選取。"],
      [
        "核對後授予管理權",
        "核對帳號後再授權，請對方重新整理。",
      ],
      ["刪除學生貼文、留言與回覆", "按貼文上方的垃圾桶或姓名旁的刪除按鈕。先核對內容再確認。"],
    ]),
  ),
  section(
    "教學",
    "預覽不是每個網站都會有圖片",
    "保持原連結可用，也保留原附件內容",
    '<table class="comparison"><thead><tr><th>內容</th><th>顯示方式</th></tr></thead><tbody><tr><td>公開網頁有封面</td><td>標題、摘要、網域與縮圖；每篇最多 8 張連結卡</td></tr><tr><td>需登入／無圖片／載入失敗</td><td>網域或類型卡，不保證網站都有封面</td></tr><tr><td>PDF 大於 20 MB</td><td>保留附件入口，不繪製首頁縮圖</td></tr><tr><td>Office 文件</td><td>文件類型封面，不是實際第一頁畫面</td></tr></tbody></table>' +
      note("公開網頁縮圖需要網際網路；私人文件不送第三方轉檔。"),
  ),
  section(
    "備份",
    "教材、完整課程與整機備份",
    "依目的選擇格式，三種 ZIP 各有用途",
    '<table class="comparison"><thead><tr><th>格式</th><th>保存內容</th><th>適用情境</th></tr></thead><tbody><tr><td>課程分享包</td><td>所選教學素材，不含學生互動</td><td>提供另一位教師備課</td></tr><tr><td>教師完整課程 ZIP</td><td>單一看板、教材與學生學習歷程</td><td>授課教師換機或課程交接；匯入為新看板</td></tr><tr><td>整機備份 ZIP</td><td>全部看板、資料庫及附件</td><td>教學空間擁有者搬移整套環境</td></tr></tbody></table>' + note("包含學生作品與名單的 ZIP 請妥善保管；匯入時選對功能，格式不可混用。"),
  ),
  section(
    "備份",
    "01　匯出完整備份 ZIP",
    "課程、附件與互動一起保存；定期留一份在其他磁碟",
    split(
      steps([
        ["開啟管理程式", "左側選「資料與備份」。"],
        ["按「匯出完整備份 ZIP」", "選擇位置，等待完成提示。"],
        ["保管備份檔", "包含學生資料與身分對應，不要公開上傳。"],
      ]),
      shot("desktop-ntpc-backup.png", "實際備份畫面；路徑與資料為教學範例", [
        [10, 24, 1],
        [35, 75, 2],
      ]),
    ),
  ),
  section(
    "備份",
    "02　安裝新電腦，選 ZIP 還原",
    "直接選 ZIP，不必先解壓縮；確認前核對內容",
    split(
      steps([
        ["新電腦安裝同版 MyPad", "先備份目的端既有課程，安排無人投稿時段。"],
        ["按「匯入備份 ZIP」", "程式檢查資料及附件；讀取摘要後再確認取代。"],
        [
          "重新啟動並登入",
          "原資料另存保留；取消不覆寫，登入狀態不隨備份搬移。",
        ],
      ]),
      shot("desktop-ntpc-backup.png", "按鈕 1 選擇備份，正式還原仍須確認", [
        [69, 72, 1],
      ]),
    ),
  ),
  section(
    "備份",
    "03　換機後，重新分享新的位址",
    "課程保留；新電腦的 IP 可能與舊電腦不同",
    steps([
      ["核對課程與權限", "登入原新北身分，確認看板數、作者與教師操作。"],
      ["開啟教材", "查看 PDF、圖片、背景及文字附件，核對留言與表情。"],
      ["更新分享網址與 QR", "從目前看板重新取得，不沿用舊電腦位址。"],
      ["用另一台裝置加入", "重新整理後仍能看到課程與教材，再恢復授課。"],
    ]),
  ),
  section(
    "排解",
    "連不到、看不到，依序找原因",
    "先確認網路及身分，避免重建同名課程造成混淆",
    '<table class="comparison"><thead><tr><th>畫面／現象</th><th>下一步</th></tr></thead><tbody><tr><td>另一台裝置開不了</td><td>確認程式、電腦喚醒、IP、43120 與 Wi-Fi 隔離</td></tr><tr><td>官方無法登入</td><td>核對新北帳號與網際網路，不傳送密碼給他人</td></tr><tr><td>找不到原課程</td><td>若剛重裝，先匯入事前另存的 ZIP；再核對 Windows／新北身分</td></tr><tr><td>班級代碼不正確</td><td>確認看板名稱，使用該課程目前的六位代碼</td></tr></tbody></table>',
  ),
  section(
    "維護",
    "更新之前，保留可回復的資料",
    "教學資料不應跟著安裝程式一起派送或公開",
    split(
      steps([
        [
          "匯出 ZIP 再更新",
          "將 ZIP 另存至其他資料夾或 Drive，確認完成後才安裝。",
        ],
        ["同學校版更新後核對", "直接查看原課程及附件；換機或原版移轉才主動匯入 ZIP。"],
        [
          "定期備份與校內管理",
          "依校方政策管理磁碟、Windows 帳號、授課網段與備份。",
        ],
      ]),
      '<div class="diagram"><p class="label">資料位置</p><p><code>%APPDATA%/PCPS MyPad/data</code></p>' +
        note(
          "一般更新保留資料並自動備份；只有明確重設與解除安裝清除本機資料。外部 ZIP 與 Drive 備份保留。",
        ) +
        "</div>",
    ),
  ),
  section(
    "教師 Google Drive",
    "在桌面授權 Google Drive",
    "先用新北教師帳號建立教學空間，再選擇存放備份的 Google 帳號。",
    split(
      steps([
        ["開啟「資料與備份」", "在 Windows 管理視窗按「授權 Google Drive」。"],
        ["到 Google 頁面確認", "選擇帳號並允許。選錯時可回到 MyPad 取消後重試。"],
        ["回到桌面核對信箱", "顯示「已連接」即可備份。換帳號請按「重新授權 Google Drive」。"],
      ]) + note("要在貼文加入教材，按「Drive 教材」選檔，再按「加入這篇貼文」。"),
      shot("drive-authorize.png", "桌面管理視窗的授權入口"),
    ),
  ),
  section(
    "教師 Google Drive",
    "匯出與還原完整備份 ZIP",
    "備份包含全部看板。還原前請先結束授課，核對帳號與檔名。",
    split(
      steps([
        ["匯出到「我的雲端硬碟 → MyPad」", "按「匯出備份 ZIP 到 Google Drive」。等大小與 SHA-256 核對完成。"],
        ["挑選要匯入的 ZIP", "按「從 Google Drive 匯入備份 ZIP」。找不到舊檔時，可按「在 Google Drive 選取其他 ZIP」。"],
        ["按「匯入並檢查」", "確認後會取代全部看板並另存原資料。取消會保留現況。"],
      ]) + note("依臺灣日期編號，例如 MyPad-20261214-1.zip、MyPad-20261214-2.zip。隔天從 -1 開始。"),
      shot("drive-backup.png", "備份清單與檔案檢查（示範帳號）"),
    ),
  ),
  section(
    "看板外觀",
    "標題與底列透明，背景自然延伸",
    "更換背景，標題與底部說明一起連動",
    split(
      steps([
        ["齒輪 → 看板外觀", "選擇純色、紋理、漸層、照片或自訂圖片。"],
        ["點選後全班自動同步", "標題與底列不鋪固定底色，背景完整透出。"],
        ["重新整理，確認外觀", "設定保留；深色背景用淺色文字，照片加文字陰影。"],
      ]),
      '<div class="header-background-demo" aria-label="透明標題與漸層背景示意"><span>外觀示意</span><h3>我的第一個共學牆</h3><p>標記地點、提出問題，一起留下學習紀錄。</p><div><b>老師的引導</b><b>我的分享</b></div><small>標題、底列與看板共用背景，不另鋪底色。</small></div>',
    ),
  ),
  section(
    "多教師",
    "同一個入口，每位老師各自教學",
    "使用自己的新北教師帳號，建立自己的課程",
    split(
      steps([
        ["開啟同一個 MyPad 主入口", "教學空間建立後，其他教師不必再次認領桌面程式。"],
        ["以自己的新北帳號登入", "共用電腦請先登出，或使用獨立瀏覽器設定檔／無痕視窗。"],
        ["按「空白看板」", "新課程歸自己擁有；從「我的看板」選擇授課課程。"],
      ]),
      '<div class="diagram"><p class="label">MY WORKSPACE</p><h3>自己的課程，自己管理</h3><p>首頁列出我擁有、協同教學及我參加的看板。</p><p>教師身分不會自動開放其他老師的課程。</p></div>',
    ),
  ),
  section(
    "多教師",
    "一起教學，先加入、再授權",
    "協同權限只適用指定看板",
    steps([
      ["邀請另一位教師", "將課程網址及六位班級代碼交給對方。"],
      ["對方登入並加入", "先取得參與資格；尚未成為協同教師。"],
      ["主功能表 → 班級與資料 → 協同教師", "核對名單中的教師姓名與帳號，授予協同權限。"],
      ["重新整理，開始共同教學", "授權後可管理及投稿；撤回協同權限後，原有貼文仍保留。"],
    ]),
  ),
  section(
    "課程轉移",
    "一份 ZIP，把完整課程帶走",
    "接手老師取得新看板，原課程繼續保留",
    split(
      steps([
        ["由看板擁有者匯出", "班級與資料 → 匯出我的完整課程 ZIP；保存下載檔。"],
        ["接手教師登入目的端", "我的看板 → 匯入教師課程 ZIP，選檔並填寫新名稱。"],
        ["完成後核對內容", "查看貼文、互動、附件及背景，再分享新網址與班級代碼。"],
      ]),
      '<div class="diagram"><p class="label">COURSE TRANSFER</p><h3>教材與學習歷程一起保留</h3><p>原作者、學生作品、留言與按讚保留。</p><p>新看板由匯入教師擁有；協同管理權需要重新授予。</p>' + note("只匯入一個課程，不覆寫其他看板。請在電腦操作，等待附件全部保存完成。") + '</div>',
    ),
  ),
  section(
    "課程簡報",
    "把一面共學牆，整理成一份簡報",
    "看板擁有者按頁首「匯出課程簡報」",
    split(
      steps([
        ["選擇要帶走的欄位", "依課程順序整理章節與貼文，長文自動分頁。"],
        ["挑選配色與分享內容", "預設只含教師已發布教材；學員作品、姓名及留言由老師自行勾選。"],
        ["產生 PPTX 與 PDF", "PowerPoint 文字可編輯；PDF 保留相同排版，教材附件提供原檔。"],
      ]),
      '<div class="diagram"><p class="label">TAKE YOUR LEARNING WITH YOU</p><h3>課程結束，學習繼續</h3><p>墨綠米金／霧藍光白，16:9 簡報。</p><p>網址與影片保留連結；PDF、Office 附件不拆頁併入簡報。</p>' + note("這是閱讀用教材快照；完整課程轉移仍使用教師課程 ZIP。") + '</div>',
    ),
  ),
  section(
    "現場下載",
    "投影 QR 碼，學員掃碼帶走教材",
    "產生後可從「已產生的簡報」再次開啟",
    steps([
      ["確認可分享，再產生", "有連結的人可下載所選教材，請先檢查貼文中的個人資料。"],
      ["顯示現場 QR 碼", "學員連到同一網路；老師保持 MyPad 開啟，裝置沿用原 HTTPS 信任設定。"],
      ["下載 PPTX、PDF 或教材附件", "學員不必取得看板編輯權。本機連結七天有效。"],
      ["需要收回時停止本機下載", "停止後連結失效；原課程不變，已下載的檔案無法收回。"],
    ]),
  ),
  section(
    "課後下載",
    "下課後，也能從 Drive 下載",
    "分享的是這次教材 ZIP，老師關機後仍可使用",
    split(
      steps([
        ["先連接教師 Google Drive", "在簡報面板展開「讓學員課後也能下載」。"],
        ["上傳並產生課後 QR 碼", "確認分享後，上傳 PPTX、PDF 與附件；校驗成功才開放連結。"],
        ["投影或傳送課後連結", "學員可用手機行動網路下載 ZIP，再解壓縮閱讀。"],
        ["停止 Drive 連結分享", "公開連結失效，私人檔案保留在老師 Drive。"],
      ]),
      '<div class="diagram"><p class="label">AFTER CLASS</p><h3>一份教材 ZIP，一個下載連結</h3><p>不公開原課程資料夾、資料庫或整機備份。</p>' + note("Drive 分享不會隨本機七天期限自動結束；重設或移除前請先管理遠端分享。") + '</div>',
    ),
  ),
  section(
    "線上更新",
    "更新時間，由老師決定",
    "我的看板或課程功能表，選「軟體更新」",
    steps([
      ["開啟更新並檢查", "管理教師在授課電腦操作。桌面更新頁開啟後，按「下載新版」。"],
      ["下載完成，下課再安裝", "校驗通過顯示 100%。按「結束授課並更新」，確認後才停止連線。"],
      ["自動備份，再完成安裝", "確認後由獨立更新程序完成安裝並重新開啟，課程、附件與設定保留。"],
      ["查看已下載的安裝檔", "按「開啟下載資料夾」。舊版無法自動安裝時，關閉 MyPad 後覆蓋安裝，不勾重設。"],
    ]),
  ),
  section(
    "更新前備份",
    "先留一份，再向前更新",
    "備份不完整，更新就停止",
    split(steps([
      ["開啟更新前備份", "在桌面「軟體更新」查看這台電腦的復原點。"],
      ["更新保留原課程", "不需重新匯入，也不會建立新的教師身分。過期的登入仍需本人重新登入。"],
      ["重設與移除才清除", "兩者會刪除本機資料及內部備份；要帶走課程，先另存外部 ZIP 或 Drive。"],
    ]), '<div class="diagram"><p class="label">CONTINUE YOUR TEACHING</p><h3>原課程，繼續使用</h3><p>本機復原點供原電腦修復；換機仍使用課程或完整 ZIP。</p>' + note("復原點含私人登入資料，請勿交給學員或公開分享。") + '</div>'),
  ),
  section(
    "隱藏欄位",
    "先讓學生猜，再揭曉實驗結果",
    "教師與協同教師可控制欄位，投影和學生看板一起更新。",
    split(
      steps([
        ["先收起答案","在「實驗結果」欄按「⋯」→「隱藏欄位」。"],
        ["討論後再揭曉","按齒輪 →「看板工具」→ 眼睛圖示「欄位顯示設定」，勾選「實驗結果」並按「套用設定」。"],
        ["一次調整多欄","可全部顯示或全部隱藏。貼文、留言與附件都會保留。"],
      ]),
      '<div style="border:1px solid #bbcfc5;background:#fffefa;color:#18382f;border-radius:18px;padding:22px 24px;text-align:left;line-height:1.5"><div style="font-size:21px;font-weight:700">欄位顯示設定</div><div style="font-size:15px;margin:4px 0 12px">顯示 2 / 3 欄</div><div style="font-size:19px;border:1px solid #cadbd4;border-radius:10px;overflow:hidden"><div style="padding:10px 14px;background:#eaf6ef">☑　觀察種子</div><div style="padding:10px 14px;background:#eaf6ef;border-top:1px solid #cadbd4">☑　小組猜想</div><div style="padding:10px 14px;color:#66716c">☐　實驗結果</div></div><div style="text-align:right;margin-top:14px"><span style="display:inline-block;border-radius:9px;padding:8px 16px;background:#146c70;color:white;font-size:16px">套用設定</span></div></div>',
    ),
  ),
  section(
    "貼文排程",
    "讓解答在討論後自動出現",
    "用臺北時間設定開始與停止。兩欄都留白，就維持原本的發布方式。",
    split(
      steps([
        [
          "先寫好解答",
          "老師新增貼文，在主題下展開「顯示時間」。"
        ],
        [
          "設定公開時段",
          "開始選 08:40，停止選 09:20，按「排程發布」。學生看板會自動同步。"
        ],
        [
          "到期後再次使用",
          "在原欄展開「排程與已到期」，編輯貼文並修改或清除時間，再儲存變更。"
        ]
      ]),
      "<div style=\"background:#eff6f4;border:1px solid #c7dfd7;color:#133e3a;border-radius:18px;padding:24px;font-size:18px;line-height:1.5\"><strong style=\"font-size:23px\">第二節課 · 公布解答</strong><div style=\"margin:16px 0 6px\">開始顯示　<span style=\"font-size:16px\">臺北時間</span></div><div style=\"background:white;padding:9px 14px;border-radius:8px\">12 月 14 日　08:40</div><div style=\"margin:12px 0 6px\">停止顯示</div><div style=\"background:white;padding:9px 14px;border-radius:8px\">12 月 14 日　09:20</div><div style=\"text-align:right;margin-top:20px\"><strong style=\"border-radius:24px;padding:8px 18px;background:#6843c9;color:white\">排程發布</strong></div></div>",
    ),
  ),
  section(
    "看板外觀",
    "依教材調整欄寬和字型",
    "在「看板外觀」點選選項，畫面立即套用，系統自動儲存。",
    split(
      steps([
        [
          "想多看幾組作品",
          "選「標準」，每欄 230 像素，方便同時比較各組的想法。"
        ],
        [
          "想看清楚圖片",
          "選「寬」，每欄 340 像素。窄螢幕會配合可用空間調整。"
        ],
        [
          "配合教室投影",
          "切換佈景，試用黑體、明體或楷體。實際字型依裝置而定。"
        ]
      ]),
      "<div style=\"background:#eef4f9;color:#193d50;padding:22px;border-radius:18px;font-size:18px\"><strong style=\"font-size:23px\">貼文寬度</strong><div style=\"padding:16px 0\">標準　230 px</div><div style=\"height:48px;width:67.65%;background:#8abdb6;border-radius:9px\"></div><div style=\"padding:16px 0\">寬　340 px</div><div style=\"height:48px;background:#196b72;border-radius:9px\"></div><div style=\"margin-top:18px\">字型　預設　黑體　明體　楷體</div></div>",
    ),
  ),
  section(
    "看板外觀",
    "從 110 款背景挑一張",
    "42 個純色、18 個漸層、18 個紋理、20 張照片與 12 幅插畫。",
    split(
      steps([
        [
          "打開背景設定",
          "點齒輪，選「看板外觀」，往下找到「背景設定」。"
        ],
        [
          "直接看實際顏色",
          "選好分類，再點縮圖。看板的顏色和亮度跟關閉選單後一樣。"
        ],
        [
          "確認已保存",
          "點選縮圖後，全班會看見新背景。勾號標示目前選項，等「已保存」出現即可關閉。"
        ]
      ]),
      shot("background-gallery.png", "照片分類與目前選用的背景"),
    ),
  ),
  section(
    "版面配置",
    "四種基本版面與班級 QR 碼",
    "齒輪 → 看板外觀 → 版面配置。點選後自動儲存，全班同步。",
    split(
      steps([
        ["置頂與移動貼文","按圖釘置頂，再按解除。在「欄位」拖曳把手可排序或換欄。"],
        ["比對作業或回顧進度","用「表格」看作者、附件與留言。「時間軸」先列置頂，再依時間排列。"],
        ["邀請學生加入","設定集中在右側，點「班級 QR 碼」即可顯示。手機可左右滑動上方分類。"],
      ]),
      shot("board-layouts.png", "看板外觀中的五種版面，已選取電子牆"),
    ),
  ),
  section(
    "地圖貼文",
    "從貼文清單找到圖釘",
    "點貼文就能查看地點。按「查附近門牌」才會把約略座標送到 Photon。",
    split(
      steps([
  [
    "開啟地圖",
    "在「看板外觀」選「版面配置」→「地圖」。手機點左下角展開貼文清單。"
  ],
  [
    "從清單找圖釘",
    "依欄位看標題與縮圖。點貼文移到圖釘，點圖釘也能選取清單中的貼文。"
  ],
  [
    "分享觀察",
    "點地圖或拖放圖釘。需要地址時按「查附近門牌」。沒有地點的貼文可從下方「未定位」開啟。"
  ]
]),
      shot("map-streets.png", "左側清單與彩色圖釘相互對應，下方顯示未定位貼文"),
    ),
  ),
  section(
    "AI 助教",
    "用 AI 建立欄位與貼文",
    "選「欄位與貼文」、「只建欄位」或「只寫貼文」",
    split(
      steps([
  [
    "開啟 AI 助教",
    "在「設定」→「看板工具」開啟助教，匯入不含個資的「欄位與貼文範例」"
  ],
  [
    "預覽與編輯",
    "按「預覽貼文」，試改新欄名或移動貼文，核對各欄篇數"
  ],
  [
    "確認發布",
    "同名可見欄位會沿用。只建空欄時按「確認建立」"
  ]
]),
      shot("ai-preview.png", "AI 助教預覽新欄位與貼文歸屬"),
    ),
  ),
  section(
    "學生分組",
    "把 36 位學生分成 6 組",
    "順序分組依加入先後排列，亂數分組適合跨桌交流。",
    split(steps([["確認 36 人已加入","在「班級與資料」開啟「學生分組與欄位投稿權限」。"],["輸入 6 組","選順序或亂數，保留「補齊各組專屬欄位」，按「自動分組」。"],["核對學生總表","姓名旁會顯示組別。學生只能在自己組和共用欄位投稿。"]]), "<div style=\"align-self:center;padding:1.1em;border:1px solid currentColor;border-radius:1em\"><h3>順序分組 · 每組 6 人</h3><div style=\"display:grid;grid-template-columns:1fr 1fr;gap:.6em;margin-block:1em\"><div style=\"padding:.45em;background:rgba(65,155,178,.14);border-radius:.4em\"><b>第 1 組</b>　1–6</div><div style=\"padding:.45em;background:rgba(65,155,178,.14);border-radius:.4em\"><b>第 2 組</b>　7–12</div><div style=\"padding:.45em;background:rgba(65,155,178,.14);border-radius:.4em\"><b>第 3 組</b>　13–18</div><div style=\"padding:.45em;background:rgba(65,155,178,.14);border-radius:.4em\"><b>第 4 組</b>　19–24</div><div style=\"padding:.45em;background:rgba(65,155,178,.14);border-radius:.4em\"><b>第 5 組</b>　25–30</div><div style=\"padding:.45em;background:rgba(65,155,178,.14);border-radius:.4em\"><b>第 6 組</b>　31–36</div></div><p>數字代表首次加入看板的順序。亂數分組會先打亂名單。</p></div>"),
  ),
  section(
    "測試學生",
    "用測試學生試上課",
    "12 位模擬學生共用這個分頁的練習內容，正式看板不受影響。",
    split(steps([["打開獨立名單","按頁首「測試學生」，選一位已登入的學生。"],["試著發文與留言","檢查自己組的「＋」，再看其他組能否投稿。"],["返回授課教師","按同一顆按鈕回到教師畫面。重新整理可清除練習。"]]),"<div style=\"display:flex;align-items:center;justify-content:center\"><img style=\"display:block;width:85%;max-height:47vh;object-fit:contain;border-radius:12px\" alt=\"測試學生名單與模擬投稿組別\" src=\"data:image/png;base64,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\"></div>"),
  ),
  section(
    "帶走",
    "把工具與教學，一起帶回課堂",
    "公開觀看不需登入；離線包解壓縮即可開啟 HTML",
    split(
      '<div class="actions">' +
        external(
          DOWNLOAD + "MyPad-PCPS-Setup-1.0.28-x64.exe",
          "Windows 安裝程式 ↓",
          "button",
        ) +
        external(
          DOWNLOAD + "MyPad-PCPS-Guide-1.0.28.docs.2.zip",
          "完整離線指南 ↓",
          "button secondary",
        ) +
        "</div>" +
        note("兩種配色內容相同；方向鍵換頁、F 全螢幕、Esc 返回。"),
      '<div class="diagram">' + qr + "</div>",
    ),
  ),
];
