/* 純本機的教學內容；不讀取帳號、金鑰或看板資料。兩套樣式共用此檔。 */
const RELEASE =
  "https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.27";
const DOWNLOAD =
  "https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.27/";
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
      `<p class="eyebrow">PCPS MyPad / Windows 11</p><h1>讓每個想法，<br><em>在課堂相遇。</em></h1><p class="intro">從安裝到第一堂共學課。<br>板橋國小專用，新北教育帳號登入。</p>${qr}<span class="edition">v1.0.27 正式版　／　2026.12.14</span>`,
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
    "v1.0.27 正式版；更新保留課程與設定",
    split(
      steps([
        ["開啟 Release", "下載 Windows x64 EXE 與 SHA256SUMS.txt。"],
        [
          "核對版本與校驗碼",
          "檔名含 1.0.27；資訊組可協助核對 SHA-256。",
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
        ["開啟桌面「HTTPS 連線」", "確認版本為 v1.0.27，查看公開憑證指紋。"],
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
    "帶走",
    "把工具與教學，一起帶回課堂",
    "公開觀看不需登入；離線包解壓縮即可開啟 HTML",
    split(
      '<div class="actions">' +
        external(
          DOWNLOAD + "MyPad-PCPS-Setup-1.0.27-x64.exe",
          "Windows 安裝程式 ↓",
          "button",
        ) +
        external(
          DOWNLOAD + "MyPad-PCPS-Guide-1.0.27.docs.2.zip",
          "完整離線指南 ↓",
          "button secondary",
        ) +
        "</div>" +
        note("兩種配色內容相同；方向鍵換頁、F 全螢幕、Esc 返回。"),
      '<div class="diagram">' + qr + "</div>",
    ),
  ),
];
