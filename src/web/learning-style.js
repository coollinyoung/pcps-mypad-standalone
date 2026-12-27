export const learningCSS = `
#learningDialog{--ink:#163548;--accent:#096d63;--line:#d5e1e7;width:min(1120px,96vw);max-width:96vw;max-height:94vh;max-height:94dvh;border:0;border-radius:18px;background:#f2f6f8;color:var(--ink);margin:auto;padding:0;overflow:hidden;font-size:15px;line-height:1.6;text-align:left;isolation:isolate}
#learningDialog[open]{display:flex;flex-direction:column}
#learningDialog::backdrop{background:#0b2137aa}
#learningDialog *{box-sizing:border-box;overflow-wrap:anywhere}
#learningDialog [hidden]{display:none!important}
#learningDialog :is(header,.la-tools,.la-stats){display:flex;align-items:center;gap:10px;flex-wrap:wrap}
#learningDialog header{position:static;justify-content:space-between;background:#143b49;color:white;padding:13px 20px}
#learningDialog h2{margin:0;font-size:21px;color:white}
#learningDialog h3{margin:4px 0 10px;color:var(--ink);font-size:17px}
#learningDialog .la-msg{background:#dff2ee;color:#115246;padding:9px 18px;font-weight:600}
#learningDialog .la-body{padding:14px;overflow:auto;overscroll-behavior:contain;min-height:0}
#learningDialog :is(section,details,.la-preview){background:white;border:1px solid var(--line);border-radius:12px;padding:12px;margin:0 0 10px}
#learningDialog summary{cursor:pointer;font-weight:bold;color:#164f63}
#learningDialog .la-tools{margin:8px 0}
#learningDialog .la-range{margin-right:auto}
#learningDialog .la-stats{justify-content:space-between;gap:6px}
#learningDialog .la-stats strong{font-size:16px;color:var(--accent)}
#learningDialog p{margin:4px 0;white-space:pre-line}
#learningDialog .la-stats p{width:100%;color:#506875}
#learningDialog :is(label,small){display:block;font-size:14px;color:#405f70}
#learningDialog :is(button,input,select,textarea){background:white;color:var(--ink);border:1px solid #bfd0db;border-radius:8px;padding:8px;font:inherit;min-height:40px;max-width:100%;margin:2px 0}
#learningDialog input[type=checkbox]{min-height:0;width:17px;height:17px;margin-right:4px;vertical-align:middle;accent-color:var(--accent)}
#learningDialog input[type=number]{width:74px;display:block}
#learningDialog .la-flex{flex:1 1 240px}
#learningDialog .la-flex :is(input,textarea){width:100%;display:block}
#learningDialog button{cursor:pointer;font-weight:600;padding:7px 12px}
#learningDialog button:disabled{opacity:.6;cursor:default}
#learningDialog button:hover,#learningDialog .active{background:#e7f6f3;border-color:var(--accent)}
#learningDialog button.la-main{background:var(--accent);color:white}
#learningDialog :focus-visible{outline:3px solid #3986dc;outline-offset:2px}
#learningDialog .la-columns{display:grid;grid-template-columns:minmax(220px,28%) minmax(0,1fr);gap:12px}
#learningDialog .la-roster{max-height:60vh;overflow:auto;position:sticky;top:0;align-self:start}
#learningDialog .la-roster button{width:100%;text-align:left;display:grid;grid-template-columns:1fr auto}
#learningDialog .la-roster :is(small,span){grid-column:1/-1;white-space:pre-line;font-size:13px;font-weight:400}
#learningDialog .la-roster small{display:none}
#learningDialog .la-roster button:is(:hover,:focus-visible) small{display:block}
#learningDialog .la-warn{font-weight:bold;color:#985300;margin-left:8px}
#learningDialog article{border-top:1px solid var(--line);padding:12px 0}
#learningDialog article strong{color:var(--accent)}
#learningDialog .la-preview pre{max-height:30vh;white-space:pre-wrap;overflow:auto;background:#f3f6f8;font-size:14px;padding:12px}
@media(max-width:680px){#learningDialog .la-columns{display:block}#learningDialog .la-roster{max-height:220px;position:static}#learningDialog .la-body{padding:8px}#learningDialog :is(input,textarea,select){font-size:16px}#learningDialog .la-msg{font-size:14px}#learningDialog button{min-height:44px}}
`;
