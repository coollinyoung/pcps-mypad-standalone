/**
 * 原創插畫以內建的圖形繪製。只儲存代號，圖形與顏色均不取自使用者輸入。
 * 構圖集中在右側與下緣，左上留給看板標題。
 */
function scene(id, name, sky, ground, shapes, dark = false) {
  // 圖庫預覽和看板背景共用插畫資料。改動構圖時同時檢查窄縮圖以及寬螢幕裁切。
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">
    <defs><linearGradient id="sky" x2="0" y2="1">
      <stop stop-color="${sky}"/><stop offset="1" stop-color="${ground}"/>
    </linearGradient></defs>
    <rect width="800" height="500" fill="url(#sky)"/>${shapes}
  </svg>`;
  return { id, name, dark, image: 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")' };
}

const sun = (x, y, radius, fill) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`;
const path = (fill, d) => `<path fill="${fill}" d="${d}"/>`;
const line = (stroke, width, d) =>
  `<path fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" d="${d}"/>`;
const birds = line('#475d73', 3, 'M460 182q9 -4 17 5q6 -12 16 -12M497 198q7 -3 12 4q5 -9 13 -8');
const cloud = (x, y, scale) =>
  `<g transform="translate(${x} ${y}) scale(${scale})" opacity=".8">` +
  path('#fffef6', 'M0 0a35 35 0 0 1 39 -34a55 55 0 0 1 107 5a32 32 0 0 1 38 29Z') + '</g>';

export const ART_BACKGROUNDS = [
  scene('paper-peaks', '青山映月', '#c4dfde', '#fff1d1',
    sun(609, 191, 79, '#fff6d6') + birds +
    path('#a6c7c1', 'M0 302L140 220L248 296L396 188L569 303L711 225L800 281V500H0Z') +
    path('#78a6a3', 'M0 238L216 345L329 277L490 367L710 225L800 286V500H0Z') +
    path('#467f81', 'M0 355L122 310L365 421L592 322L684 346L800 285V500H0Z') +
    path('#275869', 'M0 384L157 420L309 389L553 469L800 351V500H0Z')),
  scene('lemon-hill', '向陽草丘', '#bcdef5', '#fff7d2',
    sun(559, 192, 69, '#ffda80') + cloud(673, 149, .54) + cloud(314, 208, .44) +
    path('#b1cb8a', 'M0 287Q221 216 457 307T800 248V500H0Z') +
    path('#80af84', 'M0 391Q252 372 467 277T800 270V500H0Z') +
    path('#e3df91', 'M0 292Q197 287 419 380T800 400V500H0Z') +
    path('#699972', 'M0 483Q369 354 481 371T800 339V500H0Z') +
    line('#456e5b', 5, 'M650 277v-59M683 273v-69') +
    path('#436859', 'M626 247L650 168L674 247ZM664 238L683 138L704 238Z')),
  scene('paper-boat', '海上小帆', '#d6eaf2', '#fff4d5',
    cloud(427, 178, .58) + cloud(689, 145, .72) +
    path('#91cdd4', 'M0 268Q200 253 402 268T800 268V500H0Z') +
    path('#61abbf', 'M0 336Q200 363 416 322T800 326V500H0Z') +
    line('#455e77', 4, 'M596 169V318') +
    path('#fffdf0', 'M587 185L587 294H508Z') + path('#df7859', 'M604 212V294H672Z') +
    path('#315670', 'M494 304H691L657 338H527Z') +
    path('#428a9f', 'M0 402Q170 360 361 400T800 362V500H0Z') +
    line('#bfe8de', 4, 'M517 351h145M575 365h78M171 313h54M284 297h77')),
  scene('apricot-cove', '杏色海灣', '#f8c8b1', '#fff0cf',
    sun(548, 221, 94, '#fff5cc') +
    path('#e9a18b', 'M0 268H800V500H0Z') +
    line('#ffe7bb', 5, 'M448 277h202M503 291h96M516 318h79M490 350h118M537 370h88M530 397h44') +
    path('#bd7470', 'M0 233Q109 219 206 299L350 319H0ZM800 209Q674 224 643 282H800Z') +
    path('#8b596b', 'M0 355Q90 347 203 409T513 500H0ZM800 326L639 384L569 482L800 500Z') + birds),
  scene('kite-day', '風箏日', '#a4cce2', '#eaf8f5',
    cloud(-48, 388, 1.5) + cloud(162, 413, .94) + cloud(422, 223, .49) + cloud(608, 351, 1.3) +
    line('#fffdf4', 3, 'M134 490Q565 428 624 212') +
    path('#df6a4a', 'M567 185L629 138L681 174L624 266Z') +
    path('#ffd083', 'M567 185L629 138L624 266Z') + path('#fff5dd', 'M567 185L629 138L627 179Z') +
    path('#ce664f', 'M545 301l34 17l-35 12ZM455 372l26 15l-32 6Z')),
  scene('terracotta', '陶色拱門', '#f5e4d2', '#f4d8ba',
    sun(256, 236, 103, '#ecac71') +
    path('#d88b71', 'M359 500V281A167 167 0 0 1 693 281V500Z') +
    path('#a55c57', 'M410 500V290A116 116 0 0 1 642 290V500Z') +
    path('#6d4850', 'M462 500V298A64 64 0 0 1 590 298V500Z') +
    path('#a9b5a0', 'M0 340Q203 297 422 500H0Z') + path('#51716b', 'M506 500Q740 401 800 225V500Z')),
  scene('tea-leaves', '茶園葉語', '#e9f0d8', '#c1dcc8',
    sun(614, 216, 113, '#fff7dd') +
    line('#547969', 5, 'M420 512Q630 347 723 42M485 494Q625 407 808 377M142 521Q83 371 -7 307') +
    path('#799e7a', 'M653 207Q563 176 595 68Q664 124 653 207M600 304Q482 283 493 153Q588 220 600 304M518 408Q406 395 383 270Q487 314 518 408M122 465Q252 419 206 313Q118 375 122 465') +
    path('#458476', 'M632 248Q640 139 790 142Q761 230 632 248M571 343Q641 208 767 270Q678 353 571 343M651 418Q730 449 792 399Q721 374 651 418M97 416Q87 345 0 360Q42 423 97 416')),
  scene('garden-shapes', '花園剪紙', '#f5e5ed', '#f9ddb9',
    path('#9cbcaf', 'M0 360Q155 257 363 393T800 313V500H0Z') +
    line('#407769', 6, 'M597 508Q602 334 566 239M730 500Q675 405 699 319M139 500Q105 408 143 332') +
    path('#538778', 'M600 403Q651 286 688 324Q685 400 600 403M591 371Q565 293 482 323Q537 369 591 371M129 454Q155 386 217 415Q190 453 129 454') +
    [[566,220,47,'#dc8292'],[699,307,27,'#f7ab6c'],[140,313,34,'#fffdf2']].map(([x,y,r,fill]) =>
      [0,1,2,3,4,5].map(i => sun(x+r*Math.cos(i*Math.PI/3), y+r*Math.sin(i*Math.PI/3), r*.78, fill)).join('') +
      sun(x,y,r*.64,'#f8cd63')).join('')),
  scene('tide-lines', '潮汐等高線', '#c4e6ea', '#74b4c4',
    path('#4898b0', 'M0 375Q138 172 384 283T800 199V500H0Z') +
    path('#276981', 'M0 408Q142 237 392 353T800 265V500H0Z') +
    Array.from({length: 11}, (_,i) => line('#ffffff8c', 1.8, 'M-10 '+(274+i*20)+'q185 -205 410 -80T827 '+(112+i*20))).join('')),
  scene('indigo-night', '藍夜山城', '#182947', '#665d89',
    sun(593, 189, 65, '#ffe9a7') + sun(572, 166, 61, '#333e5e') +
    [[223,184],[290,149],[432,221],[716,108],[690,254],[360,74],[512,103]].map(([x,y])=>sun(x,y,3,'#efe9ff')).join('') +
    path('#414772', 'M0 305L154 228L365 345L559 283L800 338V500H0Z') +
    path('#252e52', 'M0 355L253 309L409 352L632 292L800 307V500H0Z') +
    path('#161f3e', 'M0 500V382H188V325L242 280L296 325V391H384V371L442 320L500 371V403H638V297L686 252L734 297V365H800V500Z') +
    path('#ffcf89', 'M208 331h20v32h-20ZM253 331h20v32h-20ZM432 373h20v21h-20ZM662 306h17v33h-17ZM695 306h17v33h-17Z'), true),
  scene('deep-orbit', '行星軌道', '#202740', '#454374',
    sun(596, 245, 95, '#b59cd3') +
    path('#9174af', 'M508 282Q611 297 686 217Q706 295 632 333Q552 361 508 282') +
    '<ellipse cx="596" cy="252" rx="182" ry="28" fill="none" stroke="#f0d4b1" stroke-width="8" transform="rotate(-20 596 252)"/>' +
    sun(302, 175, 17, '#e1b893') + sun(255, 366, 42, '#7396b2') +
    line('#fbecbc', 3, 'M415 146h18M424 137v18M727 364h12M733 358v12M144 288h18M153 279v18'), true),
  scene('night-forest', '星夜杉林', '#17384c', '#67a3a6',
    sun(557, 180, 62, '#e5f1ce') +
    path('#33777a', 'M0 211Q198 224 385 311T800 220V500H0Z') +
    path('#215261', 'M0 352Q188 305 410 360T800 245V500H0Z') +
    [226,363,341,295,390,352,388,318,256,197,288,232].map((y,i) =>
      path('#163e49', 'M'+(i*75-10)+' '+y+'l-46 98h18l-42 93h24l-50 138h192l-50 -138h24l-42 -93h18Z')).join(''), true),
];
