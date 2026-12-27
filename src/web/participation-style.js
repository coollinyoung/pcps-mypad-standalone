export const participationCSS = `/* 學生參與統計，僅套用在報表內。 */
#participationDialog {
  width:min(1100px,96vw);max-width:none;max-height:94vh;max-height:94dvh;
  margin:auto;padding:0;border:0;border-radius:20px;background:#f7f9fc;
  box-shadow:0 20px 80px #0316293d;color:#1e3249;text-align:left;font-size:15px;
  line-height:1.5;overflow:hidden;position:fixed;inset:0
}
#participationDialog[open]{display:flex;flex-direction:column}
#participationDialog::backdrop{background:#0c2237a1}
#participationDialog.anonymous::backdrop{background:#11283d}
#participationDialog *{box-sizing:border-box}
#participationDialog [hidden]{display:none!important}
#participationDialog :is(button,select){font:inherit;min-height:38px;line-height:1.35;max-width:100%;border:1px solid #d2dfeb;background:#fff;color:inherit;border-radius:9px;padding:7px 11px;cursor:pointer;box-shadow:none}
#participationDialog :is(button,select):focus-visible{outline:3px solid #1682c7;outline-offset:-3px}
#participationDialog button:disabled{opacity:.55;cursor:default}
#participationDialog button:hover:not(:disabled){background:#e5f2f7}
#participationDialog .sp-top,#participationDialog .sp-actions,#participationDialog .sp-tools,#participationDialog .sp-end{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
#participationDialog .sp-top{padding:18px 24px 10px;justify-content:space-between}
#participationDialog h2{margin:0;font-size:23px;font-weight:750;letter-spacing:.025em;color:#163452}
#participationDialog .sp-actions label{display:flex;align-items:center;gap:5px;min-height:38px;cursor:pointer}
#participationDialog .sp-actions input{width:18px;height:18px;accent-color:#0a7066;margin:0}
#participationDialog .sp-primary{background:#096e64;color:white;border-color:#096e64;font-weight:650}
#participationDialog .sp-primary:hover:not(:disabled){background:#08564d}
#participationDialog .sp-tools{padding:4px 24px 14px;display:grid;grid-template-columns:1fr 1fr 1.5fr 1fr}
#participationDialog .sp-tools label{display:grid;min-width:0;color:#51657a;font-size:13px;gap:3px}
#participationDialog .sp-tools select{width:100%;min-width:0;font-size:15px;color:#17334e;text-overflow:ellipsis}
#participationDialog .sp-status{font-weight:600;padding:0 24px 12px;color:#0c6d64}
#participationDialog .sp-grid{overflow:auto;overscroll-behavior:contain;min-height:90px;background:white;border-block:1px solid #dae4ed}
#participationDialog table{width:100%;margin:0;white-space:nowrap;border-collapse:separate;border-spacing:0;line-height:1.4;font-size:15px;font-variant-numeric:tabular-nums}
#participationDialog :is(th,td){text-align:center;border:0;border-bottom:1px solid #e6edf2;padding:5px 7px;background:#fff;color:#65788b}
#participationDialog th{position:sticky;top:0;background:#eaf0f6;color:#334d67;z-index:1}
#participationDialog tr>:first-child{position:sticky;left:0;text-align:left;padding-left:22px;font-weight:650;color:#17334e;z-index:1;box-shadow:1px 0 #e4ecf3;max-width:11em;white-space:normal;overflow-wrap:anywhere}
#participationDialog thead tr>:first-child{z-index:2;background:#eaf0f6}
#participationDialog th button{background:transparent;padding:5px 2px;border:0;white-space:nowrap;font-weight:650}
#participationDialog th[aria-sort] button{color:#09665e}
#participationDialog tbody tr:hover td{background:#f5fafc}
#participationDialog td button{min-width:44px;border:0;background:#e5f5f2;color:#085e55;font-weight:700}
#participationDialog td button:is(:hover,[aria-expanded=true]){background:#c4ede5;color:#063e39}
#participationDialog .sp-end{padding:12px 24px;color:#546a80;font-size:13px;gap:4px 15px}
#participationDialog .sp-detail{position:absolute;z-index:4;background:white;width:min(390px,96%);max-height:min(370px,90%);padding:12px 14px;overflow:auto;overscroll-behavior:contain;border:1px solid #bdcfde;border-radius:14px;box-shadow:0 10px 34px #05264036;overflow-wrap:anywhere}
#participationDialog .sp-detail strong{display:block;padding:6px 0 4px}
#participationDialog .sp-detail .sp-dismiss{float:right;min-width:38px;padding:0}
#participationDialog .sp-detail p{margin:7px 0 2px;color:#45607b;font-size:14px;clear:both}
#participationDialog .sp-detail .sp-jump{display:grid;width:100%;text-align:left;white-space:normal;gap:4px;padding:9px 10px;margin-top:6px;color:#07665e}
#participationDialog .sp-detail small{color:#51677e;font-size:13px;white-space:pre-wrap}
#participationDialog .sp-empty{text-align:center;padding:30px 0}
.sp-located{outline:4px solid #e59917!important;outline-offset:-3px}
@media(max-width:720px){
 #participationDialog{font-size:14px;border-radius:13px}
 #participationDialog .sp-top{padding:12px;gap:6px}
 #participationDialog h2{font-size:20px}
 #participationDialog .sp-actions{gap:6px}
 #participationDialog .sp-tools{padding:0 12px 10px;grid-template-columns:1fr 1fr;gap:5px 9px}
 #participationDialog .sp-tools select{font-size:16px;padding:5px}
 #participationDialog .sp-status,#participationDialog .sp-end{padding:5px 12px;font-size:12px}
 #participationDialog tr>:first-child{padding-left:10px;max-width:7em}
 #participationDialog td button{min-height:44px}
}
@media(max-height:540px){
 #participationDialog[open]{display:block;overflow:auto}
 #participationDialog .sp-grid{max-height:65vh}
 #participationDialog .sp-detail{max-height:78vh}
}`;
