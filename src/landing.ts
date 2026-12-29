// The front page of the public practice desk: what Kassa is, why it exists, and the proof.
import type { Config } from './config.ts';
import { FONTS, TOKENS } from './paper.ts';

const REPO = 'https://github.com/Alike001/kassa';
const USDC_DESK = 'https://usdc.kassa.iamalikex.tech';
const tx = (hash: string) => `/tx/${hash}`; // the desk's own receipt (src/receipt.ts)
const short = (hash: string) => `${hash.slice(0, 6)}…${hash.slice(-4)}`;
const naira = (n: number) => '₦' + n.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Real runs on testnet: deployments/robbery.json (25 Dec 2026) and deployments/cctp.json.
const RUNS = {
  kill: '63a3287c9298d8e84931a29be9dd04d1b157afbda778309d38aa3c1ef1dbc63f',
  mint: '06916ce530a4e16a64e94d9537c558711a237c7cd2391b3985573d2831494751',
  burn: '0x0794617abac74c60c3ead76013cf0bbad80687e3b1a862b9f20c76850ce102b2',
  returned: '805957d97f48126302257cfc730a9eac133e02bb7703977ec56f6525641dd6ff',
  refused: 'fc3a90b89acf0923bd22468272e968a8e108ea62dab307299aaea6d49995777c',
  freeze: '199b95bca68eff166bdfee54e11f39fcfa91171b39ca014d6daad26222205a77',
  lie: '223f254e6af4ed8ab201be66e79b76d7ff7e2e0810c36da1b53567d0d9591b26',
};

export function landingPage(config: Config, rate: string): string {
  const r = Number(rate) || 0;
  const out = r ? naira(Math.round(99 * r * 100) / 100) : '—';
  const pill = (kind: 'ok' | 'wait' | 'no', text: string) => `<span class="pill ${kind}">${text}</span>`;
  const link = (hash: string) => `<a class="hash" href="${tx(hash)}">${short(hash)}</a>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Kassa: the open-source anchor server. Stellar in, naira out.</title>
<meta name="description" content="Kassa is free, open-source software a business runs to pay naira into a bank account for USDC from any Stellar wallet, and the reverse. Live on Stellar testnet.">
${FONTS}
<style>${TOKENS}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 Geist,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}img{max-width:100%}
.w{max-width:1200px;margin:0 auto;padding:0 40px;position:relative}
.frame{border-left:1px solid var(--line);border-right:1px solid var(--line);max-width:1200px;margin:0 auto}
.d{font-family:Geist,system-ui,sans-serif;font-weight:400;text-transform:uppercase;line-height:.92;letter-spacing:-1px;margin:0}
.lab{font:500 12.5px/1.4 'Geist Mono',monospace;letter-spacing:1.25px;text-transform:uppercase;color:var(--muted)}
.m{font-family:'Geist Mono',monospace}
.btn{display:inline-flex;align-items:center;gap:10px;font:500 13px/1 'Geist Mono',monospace;letter-spacing:1px;text-transform:uppercase;text-decoration:none;padding:16px 20px;border:1px solid var(--ink);color:var(--ink);background:transparent;cursor:pointer}
.btn.y{background:var(--stellar);border-color:var(--stellar);color:#211711}
.btn:hover{transform:translateY(-1px)}.btn:focus-visible,a:focus-visible,button:focus-visible,summary:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
.pill{justify-self:start;align-self:center;display:inline-block;font:500 11px/1 'Geist Mono',monospace;letter-spacing:1px;text-transform:uppercase;padding:5px 7px;border:1px solid currentColor;border-radius:2px;white-space:nowrap}
.pill.ok{color:var(--paid)}.pill.wait{color:var(--waiting)}.pill.no{color:var(--refused)}
.hash{font:12px 'Geist Mono',monospace;color:var(--muted);text-underline-offset:3px}
.banner{background:var(--bar);color:#f6f4f1;font:12px/1.4 'Geist Mono',monospace;text-align:center;padding:9px 16px}
.banner b{border:1px solid #6b5c53;padding:2px 6px;margin-right:8px;font-weight:500}.banner a{color:var(--stellar)}
nav{border-bottom:1px solid var(--line);background:var(--paper);position:sticky;top:0;z-index:5}
nav .w{display:flex;align-items:center;gap:28px;height:64px}
.logo{display:flex;align-items:center;gap:8px;text-decoration:none;font:600 18px Geist,sans-serif;letter-spacing:-.3px}
.logo i{width:22px;height:22px;background:var(--stellar);display:grid;place-items:center;font:400 15px Anton,sans-serif;font-style:normal;color:#211711}
nav .sp{flex:1}nav .l{font:500 12.5px 'Geist Mono',monospace;letter-spacing:1px;text-transform:uppercase;text-decoration:none;color:var(--muted)}nav .l:hover{color:var(--ink)}
nav .btn{padding:11px 14px;font-size:12px}
section{border-bottom:1px solid var(--line)}
.hero{padding:72px 0 0}
.hero-top{display:grid;grid-template-columns:1fr 300px;gap:48px;align-items:end}
.hero h1{font-size:96px}
.hero h1 span{background:linear-gradient(transparent 62%,var(--stellar) 62%,var(--stellar) 92%,transparent 92%);padding:0 4px;margin:0 -4px}
.lede{font-size:19px;line-height:1.55;max-width:620px;margin:26px 0 30px;color:var(--ink)}
.lede b{font-weight:600}
.ctas{display:flex;flex-wrap:wrap;gap:12px;align-items:center}
.cmd{display:inline-flex;align-items:center;gap:12px;border:1px solid var(--line);background:var(--card);padding:0 0 0 16px;font:14px 'Geist Mono',monospace;height:47px}
.cmd i{color:var(--muted);font-style:normal}.cmd button{height:100%;border:0;border-left:1px solid var(--line);background:none;font:500 11px 'Geist Mono',monospace;letter-spacing:1px;text-transform:uppercase;padding:0 14px;cursor:pointer;color:var(--muted)}
.facts{border-top:1px solid var(--ink)}
.facts div{display:flex;justify-content:space-between;gap:16px;padding:12px 0;border-bottom:1px solid var(--line);font-size:14px}
.facts dt{font:500 11.5px 'Geist Mono',monospace;letter-spacing:1.2px;text-transform:uppercase;color:var(--muted)}.facts dd{margin:0;text-align:right;font-weight:500}
#rate.flash{background:var(--stellar);color:#211711}
.panel{margin-top:56px;border:1px solid var(--ink);background:var(--card)}
.panel-h{background:var(--bar);color:#f6f4f1;display:flex;justify-content:space-between;gap:16px;padding:11px 16px;font:12px 'Geist Mono',monospace;letter-spacing:1px;text-transform:uppercase}
.panel-h span:last-child{color:#c9bdb2}
.tiles{display:grid;grid-template-columns:repeat(3,1fr)}
.tile{padding:18px 18px 16px;border-right:1px solid var(--line);border-bottom:1px solid var(--line);display:flex;flex-direction:column;gap:6px;min-height:150px}
.tile:nth-child(3n){border-right:0}.tile:nth-last-child(-n+3){border-bottom:0}
.tile .top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.tile h4{margin:0;font-size:15px;font-weight:600;line-height:1.3}
.tile p{margin:0;font-size:13.5px;color:var(--muted);line-height:1.45}.tile .hash{margin-top:auto}
.panel-f{display:flex;justify-content:space-between;gap:16px;padding:11px 16px;border-top:1px solid var(--ink);font:12px 'Geist Mono',monospace;color:var(--muted)}
.figs{display:grid;grid-template-columns:repeat(4,1fr);margin-top:56px;border-top:1px solid var(--line)}
.figs div{padding:22px 24px 26px;border-right:1px solid var(--line)}.figs div:last-child{border-right:0}.figs div:first-child{padding-left:0}
.figs b{display:block;font:400 54px/1 Anton,sans-serif;margin:10px 0 8px}.figs small{font-size:13px;color:var(--muted);line-height:1.45;display:block}
.sec{padding:112px 0}
.head{display:flex;gap:22px;align-items:flex-start;margin-bottom:26px}
.num{font:400 104px/.8 Anton,sans-serif;letter-spacing:-2px}
.head .lab{display:block;margin-bottom:10px}.head h2{font-size:72px}
.intro{max-width:560px;font-size:17px;color:var(--muted);margin:0 0 48px}
.split{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid var(--ink)}
.split>div{padding:40px 40px 44px 0}.split>div+div{padding:40px 0 44px 40px;border-left:1px solid var(--line);background:var(--card);padding-left:40px;padding-right:40px}
.split h3{font-size:56px;margin:12px 0 16px}.split p{margin:0 0 18px;max-width:470px}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:20px 0 26px}.chips span{font-size:13.5px;border:1px solid var(--line);background:var(--paper-2);padding:6px 10px}
.mini-figs{display:flex;gap:40px}.mini-figs b{display:block;font:400 52px/1 Anton,sans-serif}.mini-figs>div{max-width:220px}.mini-figs small{display:block;margin-top:6px;font-size:13px;line-height:1.45;color:var(--muted)}
.mini-figs a{color:var(--muted)}
.receipt{border:1px solid var(--ink);margin:22px 0 26px;max-width:420px;background:var(--paper)}
.receipt div{display:flex;justify-content:space-between;padding:10px 14px;border-bottom:1px solid var(--line);font-size:14.5px}.receipt div:last-child{border-bottom:0;font-weight:600}
.receipt .m{font-size:13.5px}.ok-t{color:var(--paid)}
.note{border-left:3px solid var(--stellar);padding:4px 0 4px 16px;font-size:15px;max-width:900px;margin:40px 0 0}
.now{display:grid;grid-template-columns:repeat(3,1fr);margin-top:56px;border-top:1px solid var(--line)}
.now div{padding:24px 28px 0 0}.now div+div{padding-left:28px;border-left:1px solid var(--line)}
.now b{font:400 40px/1 Anton,sans-serif;display:block;margin:8px 0 10px}.now p{margin:0 0 10px;font-size:14.5px}.now a{font:12px 'Geist Mono',monospace;color:var(--muted)}
.how{background:var(--paper-2)}.how-g{display:grid;grid-template-columns:340px 1fr}
.how-l{padding:112px 40px 112px 0;border-right:1px solid var(--line)}.steps{padding:64px 0}
.how-l .sticky{position:sticky;top:110px}.how-l .head h2{font-size:64px}
.flow{display:grid;gap:0;margin:30px 0 0;border:1px solid var(--ink);background:var(--card)}
.flow div{display:flex;justify-content:space-between;padding:10px 14px;border-bottom:1px solid var(--line);font-size:13.5px}.flow div:last-child{border:0}.flow span:last-child{font-family:'Geist Mono',monospace;font-size:12px;color:var(--muted)}
.steps{display:grid}
.step{display:grid;grid-template-columns:80px 1fr 300px;gap:28px;align-items:center;padding:44px 0 44px 48px;border-bottom:1px solid var(--line)}.step:last-child{border-bottom:0}
.step .n{font:400 64px/1 Anton,sans-serif}
.step h3{margin:0 0 8px;font-size:22px;font-weight:600;letter-spacing:-.3px}.step p{margin:0;color:var(--muted);font-size:15px}
.ui{border:1px solid var(--ink);background:var(--card);font-size:13px}
.ui-h{display:flex;justify-content:space-between;padding:8px 12px;border-bottom:1px solid var(--ink);font:500 11px 'Geist Mono',monospace;letter-spacing:1px;text-transform:uppercase}
.ui-b{padding:12px}.ui-r{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px dashed var(--line)}.ui-r:last-child{border:0}
.ui-r b{font-weight:600}.ui-field{border:1px solid var(--line);padding:8px 10px;font:15px 'Geist Mono',monospace;margin:4px 0 8px;background:var(--paper)}
.fp{display:grid;place-items:center;padding:14px 0 6px}.fp svg{width:46px;height:46px}
.sms{background:var(--paper-2);border:1px solid var(--line);padding:10px 12px;font:12.5px/1.6 'Geist Mono',monospace}
.sides{display:grid;grid-template-columns:1fr 1fr;border:1px solid var(--ink)}
.side{padding:36px 36px 30px}.side+.side{border-left:1px solid var(--ink);background:var(--bar);color:#f6f4f1}
.side h3{font-size:44px;margin:10px 0 22px}.side ul{list-style:none;margin:0;padding:0}
.side li{padding:14px 0;border-top:1px solid var(--line);display:grid;grid-template-columns:22px 1fr;gap:8px}.side+.side li{border-color:#4a3a30}
.side li i{font-style:normal;color:var(--paid);font-weight:700}.side+.side li i{color:var(--stellar)}
.side li small{display:block;color:var(--muted);font-size:13.5px;margin-top:2px}.side+.side li small{color:#c9bdb2}.side+.side .lab{color:#c9bdb2}
.box{border:1px solid var(--ink);background:var(--card)}
.row2{display:grid;grid-template-columns:1fr 1fr}.row3{display:grid;grid-template-columns:repeat(3,1fr)}
.box .c{padding:30px;border-bottom:1px solid var(--line)}.row2 .c+.c,.row3 .c+.c{border-left:1px solid var(--line)}
.box>div:last-child .c{border-bottom:0}
.c .lab{display:block;margin-bottom:10px}.c h3{margin:0 0 8px;font-size:21px;font-weight:600;letter-spacing:-.3px}.c p{margin:0 0 16px;color:var(--muted);font-size:14.5px}
.log{border:1px solid var(--line);font-size:13px}.log div{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;padding:9px 12px;border-bottom:1px solid var(--line)}.log div:last-child{border:0}
.log .m{font-size:12px;color:var(--muted)}
.code{background:var(--ink-2);color:#efe6dc;font:12.5px/1.75 'Geist Mono',monospace;padding:14px 16px;overflow-x:auto;white-space:pre}
.code .g{color:#8fd3a8}.code .r{color:#f08a5d}.code .y{color:var(--stellar)}.code .d2{color:#a8998d}
.chain{display:flex;align-items:stretch;gap:0;font-size:13px}.chain div{flex:1;border:1px solid var(--line);padding:10px 12px}.chain div+div{border-left:0}.chain b{display:block;font-weight:600}
.proof{border-top:1px solid var(--ink)}
.proof .r{display:grid;grid-template-columns:1.6fr 170px 150px;gap:20px;align-items:center;padding:16px 0;border-bottom:1px solid var(--line);font-size:15px}
.proof .r.h{font:500 11.5px 'Geist Mono',monospace;letter-spacing:1.2px;text-transform:uppercase;color:var(--muted);padding:12px 0}
.log2 .it{display:grid;grid-template-columns:120px 110px 1fr;gap:24px;padding:22px 0;border-bottom:1px solid var(--line)}.log2 .it:first-child{border-top:1px solid var(--ink)}
.log2 h4{margin:0 0 4px;font-size:17px;font-weight:600}.log2 p{margin:0;color:var(--muted);font-size:14.5px}.log2 .lab{padding-top:3px}
.faq{display:grid;grid-template-columns:360px 1fr;gap:64px}
.faq .head h2{font-size:64px}
details{border-top:1px solid var(--line);padding:18px 0}details:last-child{border-bottom:1px solid var(--line)}
summary{cursor:pointer;font-weight:600;font-size:17px;list-style:none;display:flex;justify-content:space-between;gap:20px}summary::-webkit-details-marker{display:none}
summary::after{content:'+';font:400 22px/1 'Geist Mono',monospace;color:var(--muted)}details[open] summary::after{content:'–'}
details p{margin:10px 0 0;color:var(--muted);max-width:640px}
.run{background:var(--bar);color:#f6f4f1;border-bottom:0}
.run .w{display:grid;grid-template-columns:1fr 1fr;gap:56px;padding-top:104px;padding-bottom:104px;align-items:center}
.run h2{font-size:80px}.run p{color:#c9bdb2;font-size:17px;max-width:460px;margin:20px 0 30px}
.run .btn:not(.y){border-color:#f6f4f1;color:#f6f4f1}
.term{background:#0f0b08;border:1px solid #4a3a30;font:13px/1.85 'Geist Mono',monospace;padding:20px 22px;color:#efe6dc;overflow-x:auto;white-space:pre}
.term .y{color:var(--stellar)}.term .g{color:#8fd3a8}.term .d2{color:#8a7d72}
footer{background:var(--bar);color:#a8998d;font:12px 'Geist Mono',monospace;border-top:1px solid #4a3a30}
footer .w{display:flex;justify-content:space-between;gap:20px;padding-top:22px;padding-bottom:22px;flex-wrap:wrap}footer a{color:#efe6dc}
.reveal{opacity:0;transform:translateY(8px);transition:opacity .24s ease-out,transform .24s ease-out}.reveal.in{opacity:1;transform:none}
@media (max-width:1000px){
 .hero-top,.split,.sides,.row2,.row3,.faq,.run .w,.how-g{grid-template-columns:1fr}
 .tiles{grid-template-columns:1fr 1fr}.tile:nth-child(3n){border-right:1px solid var(--line)}.tile:nth-child(2n){border-right:0}.tile:nth-last-child(-n+3){border-bottom:1px solid var(--line)}.tile:nth-last-child(-n+2){border-bottom:0}
 .how-l{padding:80px 0 24px;border:0}.steps{padding:0 0 48px}.step{padding-left:0}
 .split>div,.split>div+div{padding:32px 24px}.split>div:first-child{padding-left:0;padding-right:0}
 .split>div+div{border-left:0;border-top:1px solid var(--line)}
 .side+.side{border-left:0;border-top:1px solid var(--ink)}.row2 .c+.c,.row3 .c+.c{border-left:0;border-top:1px solid var(--line)}
 .now{grid-template-columns:1fr}.now div+div{border-left:0;padding-left:0;border-top:1px solid var(--line);margin-top:20px}
}
@media (max-width:700px){
 .w{padding:0 20px}nav .l{display:none}.banner{font-size:11px}
 .hero{padding-top:44px}.hero h1{font-size:58px}.lede{font-size:17px}
 .head{gap:14px}.num{font-size:60px}.head h2,.how-l .head h2,.faq .head h2{font-size:42px}.split h3{font-size:40px}.side h3{font-size:34px}.run h2{font-size:50px}
 .sec{padding:72px 0}.tiles{grid-template-columns:1fr}.tile{border-right:0!important;border-bottom:1px solid var(--line)!important;min-height:0}.tile:last-child{border-bottom:0!important}
 .figs{grid-template-columns:1fr 1fr}.figs div{padding:18px 14px 20px}.figs div:nth-child(2n){border-right:0}.figs div:nth-child(odd){padding-left:0}.figs div:nth-child(-n+2){border-bottom:1px solid var(--line)}.figs b{font-size:40px}
 .step{grid-template-columns:1fr;gap:14px;padding:32px 0}.step .n{font-size:44px}
 .proof .r{grid-template-columns:1fr auto;gap:8px 12px}.proof .r>a{grid-column:1/-1}.proof .r.h span:last-child{display:none}
 .log2 .it{grid-template-columns:1fr auto;gap:6px 12px}.log2 .it>div:last-child{grid-column:1/-1}
 .panel-h,.panel-f{flex-direction:column;gap:4px}.mini-figs{gap:24px}.cmd{width:100%;justify-content:space-between}.ctas .btn{width:100%;justify-content:center}
 .box .c,.side{padding:24px 20px}.split>div+div{padding:28px 20px}.chain{flex-direction:column}.chain div+div{border-left:1px solid var(--line);border-top:0}
}
@media (prefers-color-scheme:dark){.hero h1 span{background:none;color:var(--stellar)}}
@media (prefers-reduced-motion:reduce){*{transition:none!important;scroll-behavior:auto!important}.reveal{opacity:1;transform:none}}
</style></head><body>
<div class="banner"><b>TESTNET</b>Practice money, simulated bank, not audited. Everything on Stellar is real. <a href="#proof">See the proof →</a></div>
<nav><div class="w"><a class="logo" href="#"><i>K</i>Kassa</a><span class="sp"></span>
<a class="l" href="#problem">Why</a><a class="l" href="#how">How it works</a><a class="l" href="#features">Features</a><a class="l" href="#proof">Proof</a><a class="l" href="#faq">FAQ</a><a class="l" href="${REPO}">GitHub</a>
<a class="btn y" href="/demo/wallet">Try it</a></div></nav>

<section class="hero"><div class="w">
<div class="hero-top"><div>
<h1 class="d">Stellar in.<br><span>Naira out.</span></h1>
<p class="lede"><b>Kassa is free, open-source software a business runs to become a Stellar anchor.</b> People send USDC from any Stellar wallet and get naira in their bank account, or pay naira and get USDC. It replaces SDF's Anchor Platform, which retires in 2027.</p>
<div class="ctas"><a class="btn y" href="/demo/wallet">Try a cash-out, no wallet needed →</a><span class="cmd"><span><i>$</i> npx kassa-kit start</span><button type="button" data-copy="npx kassa-kit start">Copy</button></span></div>
</div>
<dl class="facts">
<div><dt>Rate now</dt><dd><span id="rate">${r ? naira(r) : '—'}</span> / USDC</dd></div>
<div><dt>Tokens</dt><dd>USDC, or any Stellar asset</dd></div>
<div><dt>Pay from</dt><dd>Stellar · Arc · Base · Ethereum</dd></div>
<div><dt>Pays out</dt><dd>Naira to a bank account</dd></div>
<div><dt>Wallet needed</dt><dd>No, a passkey makes one</dd></div>
</dl></div>

<div class="panel" aria-label="Recent runs on the live practice desk">
<div class="panel-h"><span>Live desk · kassa.iamalikex.tech · testnet</span><span>Rate checked against 2 oracles + 1 public feed</span></div>
<div class="tiles">
<div class="tile reveal"><div class="top"><h4>Cash-out KASSA-9</h4>${pill('ok', 'Paid once')}</div><p>Server killed in the middle of the bank payout, then restarted. The bank paid one time.</p>${link(RUNS.kill)}</div>
<div class="tile reveal"><div class="top"><h4>1 USDC from Arc</h4>${pill('ok', 'Paid ₦1,485')}</div><p>Burned on Arc, minted on Stellar by Circle, paid to the bank. No Stellar wallet used.</p>${link(RUNS.mint)}</div>
<div class="tile reveal"><div class="top"><h4>9.99 sent for 10.00</h4>${pill('ok', 'Returned')}</div><p>The wrong amount matched no request, so Kassa held it and sent it back by itself.</p>${link(RUNS.returned)}</div>
<div class="tile reveal"><div class="top"><h4>Stolen key asks for 10,000</h4>${pill('no', 'Capped')}</div><p>The vault let 1,000 out, refused the rest, and was frozen within a minute.</p>${link(RUNS.refused)}</div>
<div class="tile reveal"><div class="top"><h4>Paid 1, claimed 30</h4>${pill('no', 'Refused')}</div><p>Kassa reads the real payment on chain. A wallet's claim is never trusted.</p>${link(RUNS.lie)}</div>
<div class="tile reveal"><div class="top"><h4>Replayed sign-in</h4>${pill('no', 'Refused')}</div><p>A used login challenge was sent again: "this challenge was already used".</p><span class="hash">no transaction · refused at login</span></div>
</div>
<div class="panel-f"><span>Vault 10,030 TUSD · books balance</span><span>Run 25 Dec 2026 · <a href="/rob">rob the desk yourself →</a></span></div>
</div>

<div class="figs">
<div><span class="lab">Memory</span><b>115 MiB</b><small>one process, against about 1,167 MiB in 3 containers for the Anchor Platform setup it replaces</small></div>
<div><span class="lab">Official tests</span><b>86 / 86</b><small>SDF's own anchor test suite, passed on this server</small></div>
<div><span class="lab">To freeze a thief</span><b>&lt; 1 min</b><small>from the first refused withdrawal to the vault being paused</small></div>
<div><span class="lab">XLM the customer needs</span><b>0</b><small>Kassa pays the network fee and opens new accounts</small></div>
</div>
</div></section>

<section class="sec" id="problem"><div class="w">
<div class="head"><span class="num">01</span><div><span class="lab">The problem</span><h2 class="d">Dollars move fast.<br>Naira doesn't.</h2></div></div>
<p class="intro">Getting USDC onto Stellar takes seconds. Turning it into naira in a Nigerian bank account still runs through middlemen.</p>
<div class="split">
<div><span class="lab">Before · how Ali cashes out today</span><h3 class="d">Three middlemen</h3>
<p>Ali, who built Kassa, is a developer in Nigeria. To turn crypto into naira he uses one of three routes. Each has its own rate, its own fee and its own risk.</p>
<div class="chips"><span>An exchange, then sell for naira</span><span>An off-ramp app</span><span>A vendor he has to trust</span></div>
<div class="mini-figs"><div><b>Oct 2026</b><small>“The blockchain worked, but the off-ramp did not”: three large African payment firms, in <a href="https://techcabal.com/2026/10/22/africas-stablecoin-breaks-at-the-off-ramp/">TechCabal</a></small></div><div><b>Feb 2024</b><small>Binance <a href="https://techcabal.com/2024/03/05/breaking-binance-to-discontinue-all-naira-services/">delisted naira</a> from its P2P market</small></div></div>
</div>
<div><span class="lab">After · a business runs Kassa</span><h3 class="d">One anchor</h3>
<p>The wallet sends USDC to the business's Kassa desk. Kassa checks the payment on chain, prices it against Stellar's oracles, and pays the bank.</p>
<div class="receipt"><div><span>You send</span><span class="m">100.00 USDC</span></div><div><span>Fee (1%)</span><span class="m">1.00 USDC</span></div><div><span>Rate</span><span class="m" id="rate2">${r ? naira(r) : '—'}</span></div><div><span>Your bank gets</span><span class="m ok-t" id="out">${out}</span></div></div>
<div class="mini-figs"><div><b>1</b><small>step for the customer</small></div><div><b>0</b><small>strangers to trust</small></div></div>
</div></div>
<p class="note">Exchanges such as Kraken and Coinbase do accept USDC on Stellar. The gap is the last step: from USDC to naira in a bank account. That step is what an anchor does.</p>
<div class="now">
<div><span class="lab">Why now</span><b>Deprecated</b><p>SDF's Anchor Platform reaches end of life no earlier than the end of Q1 2027. Anchors running it need a new server.</p><a href="https://github.com/stellar/anchor-platform">github.com/stellar/anchor-platform</a></div>
<div><span class="lab">New in 2026</span><b>CCTP → Stellar</b><p>Circle opened a USDC route into Stellar. A draft standard asks anchors to take it. Kassa does.</p><a href="https://github.com/stellar/stellar-protocol/discussions/2032">stellar-protocol discussion #2032</a></div>
<div><span class="lab">Coming in 2027</span><b>Quantum-safe</b><p>SDF moved post-quantum signers for accounts up to Q1 2027. Kassa's vault admin already needs one.</p><a href="https://stellar.org/blog/foundation-news/stellars-quantum-preparedness-update">stellar.org · 4 Dec 2026</a></div>
</div>
</div></section>

<section class="how" id="how"><div class="w how-g">
<div class="how-l"><div class="sticky">
<div class="head"><span class="num">02</span><div><span class="lab">How it works</span><h2 class="d">Four steps</h2></div></div>
<p class="intro" style="margin-bottom:0">A cash-out as the customer sees it on our practice desk. Each step is a testnet transaction you can look up.</p>
<div class="flow"><div><span>Any chain</span><span>Arc · Base · Ethereum</span></div><div><span>Any Stellar wallet</span><span>SEP-24 · SEP-6 · passkey</span></div><div><span>Kassa vault</span><span>checked · priced · capped</span></div><div><span>Bank account</span><span>paid once</span></div></div>
<p style="margin:28px 0 0"><a class="btn y" href="/demo/wallet">Do it yourself →</a></p>
</div></div>
<div class="steps">
<div class="step"><span class="n">1</span><div><h3>Get a wallet in one tap</h3><p>Your fingerprint or face makes a Stellar smart wallet and signs you in (SEP-45). No seed phrase. Already have a wallet? Use it.</p></div>
<div class="ui"><div class="ui-h"><span>Make your wallet</span><span>1/4</span></div><div class="ui-b"><div class="fp"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 11v4M8.5 8.5a5 5 0 0 1 7 0M6 12a6 6 0 0 1 12 0M9 15a3 3 0 0 1 6 0v3M6.5 17a8 8 0 0 1-.5-2"/></svg></div><div class="ui-r"><span>Passkey</span><b class="ok-t">created</b></div><div class="ui-r"><span>Wallet</span><span class="m">CB6L…MH4O3</span></div></div></div></div>
<div class="step"><span class="n">2</span><div><h3>See the rate and fee first</h3><p>The rate comes from Stellar's Reflector and RedStone oracles. If the sources disagree or go stale, Kassa refuses to quote rather than guess.</p></div>
<div class="ui"><div class="ui-h"><span>Cash out</span><span>2/4</span></div><div class="ui-b">Amount in USDC<div class="ui-field">100</div><div class="ui-r"><span>Rate</span><b id="rate3">${r ? naira(r) : '—'}</b></div><div class="ui-r"><span>Fee 1%</span><b>1.00 USDC</b></div><div class="ui-r"><span>You get</span><b class="ok-t" id="out2">${out}</b></div></div></div></div>
<div class="step"><span class="n">3</span><div><h3>Pay once, with no XLM</h3><p>Your passkey signs one transfer. Kassa pays the network fee, then checks the payment on chain before anything else happens.</p></div>
<div class="ui"><div class="ui-h"><span>Send 100 USDC</span><span>3/4</span></div><div class="ui-b"><div class="ui-r"><span>To</span><span class="m">Kassa vault</span></div><div class="ui-r"><span>Network fee</span><b class="ok-t">paid by Kassa</b></div><div class="ui-r"><span>On chain</span><b class="ok-t">received ✓</b></div></div></div></div>
<div class="step"><span class="n">4</span><div><h3>Naira lands in the bank</h3><p>The payout runs once, even if the server dies halfway. On the practice desk the bank is simulated, and says so.</p></div>
<div class="ui"><div class="ui-h"><span>Practice Bank</span><span>4/4</span></div><div class="ui-b"><div class="sms">Credit: NGN <span id="out3">${out.replace('₦', '')}</span><br>Desc: KASSA cash-out<br>Status: paid once</div></div></div></div>
</div></div></section>

<section class="sec"><div class="w">
<div class="head"><span class="num">03</span><div><span class="lab">Two sides, one server</span><h2 class="d">Simple to use.<br>Hard to rob.</h2></div></div>
<div class="sides" style="margin-top:40px">
<div class="side"><span class="lab">For customers</span><h3 class="d">Cash out from any wallet</h3><ul>
<li><i>✓</i><span>The wallet they already use<small>SEP-24 and SEP-6, the standards Stellar wallets speak</small></span></li>
<li><i>✓</i><span>Or no wallet at all<small>A passkey makes one. No seed phrase, no XLM to buy first</small></span></li>
<li><i>✓</i><span>USDC from Arc, Base or Ethereum<small>Through Circle's CCTP route into Stellar</small></span></li>
<li><i>✓</i><span>A fair rate, shown first<small>From Stellar's oracles, with the fee before you pay</small></span></li>
<li><i>✓</i><span>Never stuck<small>Unpaid requests expire in an hour. Wrong amounts go back by themselves</small></span></li></ul></div>
<div class="side"><span class="lab">For the business</span><h3 class="d">Run an anchor on one box</h3><ul>
<li><i>✓</i><span>Replaces SDF's Anchor Platform<small>SDF's reference business server runs on Kassa unchanged</small></span></li>
<li><i>✓</i><span>One process, 115 MiB<small>Instead of three containers and about 1.2 GB</small></span></li>
<li><i>✓</i><span>A vault a stolen key can't empty<small>A Soroban contract caps what leaves each day and freezes in seconds</small></span></li>
<li><i>✓</i><span>Quantum-safe admin<small>Vault changes need an ML-DSA-65 and an Ed25519 signature</small></span></li>
<li><i>✓</i><span>An operator desk<small>Big transfers wait for a person. Everything else runs by itself</small></span></li></ul></div>
</div></div></section>

<section class="sec" id="features" style="background:var(--paper-2)"><div class="w">
<div class="head"><span class="num">04</span><div><span class="lab">Every feature</span><h2 class="d">Built for what goes wrong</h2></div></div>
<p class="intro">Moving money is easy until a key leaks, a server crashes or a price feed lies. Each feature below is there for one of those.</p>
<div class="box">
<div class="row2">
<div class="c"><span class="lab">Circle CCTP v2 · new in 2026</span><h3>USDC from another chain, straight to a bank</h3><p>The customer burns USDC on Arc, Base or Ethereum with MetaMask. Circle mints it on Stellar, and Kassa checks Circle's signed message itself before it pays.</p>
<div class="chain"><div><b>Arc</b>burn 1 USDC</div><div><b>Stellar</b>mint 1 USDC</div><div><b>Bank</b>₦1,485</div></div>
<p style="margin:12px 0 0"><a class="hash" href="${tx(RUNS.mint)}">mint ${short(RUNS.mint)}</a> · <a class="hash" href="${USDC_DESK}/demo/cctp">try it with MetaMask →</a></p></div>
<div class="c"><span class="lab">Reflector · RedStone · public feed</span><h3>A rate it can defend</h3><p>Two oracles on Stellar mainnet, checked against each other and a public feed. Too far apart, too old, or a sudden jump: no quote.</p>
<div class="log"><div><span>Naira: Reflector vs public feed</span>${pill('ok', '0.03% apart')}</div><div><span>USDC: Reflector vs RedStone</span>${pill('ok', 'agree')}</div><div><span>A fixed rate of 1,500 tried</span>${pill('no', '7.5% off · refused')}</div></div>
<p style="margin:12px 0 0"><a class="hash" href="/prices">/prices · what the guard sees now</a></p></div>
</div>
<div class="row3">
<div class="c"><span class="lab">Soroban vault</span><h3>Capped and freezable</h3><p>We published a practice vault's real key. A thief asking for 10,000 got 1,000, then a freeze.</p><a class="hash" href="${tx(RUNS.freeze)}">frozen ${short(RUNS.freeze)}</a></div>
<div class="c"><span class="lab">Crash-safe payouts</span><h3>Paid once</h3><p>Kill the server in the middle of a payout and restart it. The bank pays one time, not two.</p><span class="hash">KASSA-9 · bank payments: 1</span></div>
<div class="c"><span class="lab">Expire · return</span><h3>Nothing stays stuck</h3><p>A request nobody pays closes after an hour. Money that matches no request goes back by itself.</p><a class="hash" href="${tx(RUNS.returned)}">returned ${short(RUNS.returned)}</a></div>
</div>
<div class="row2">
<div class="c"><span class="lab">ML-DSA-65 + Ed25519</span><h3>Quantum-safe admin</h3><p>Raising the daily cap, unfreezing or changing the operator needs both a post-quantum and a classic signature. Either one alone is refused on chain.</p>
<div class="code"><span class="d2">$</span> kassa admin cap 2500
<span class="g">Done, signed with ML-DSA-65 and Ed25519</span>
<span class="d2">$</span> <span class="d2"># the same change with one key</span>
<span class="r">refused by the guard contract</span></div></div>
<div class="c"><span class="lab">SEP-45 · passkeys · fee relay</span><h3>No seed phrase, no XLM</h3><p>Passkey smart wallets and OpenZeppelin smart accounts sign in with SEP-45. Kassa pays the network fee, and opens a new account with 2 XLM on cash-in.</p>
<div class="log"><div><span>SDF TypeScript wallet SDK</span>${pill('ok', 'works')}</div><div><span>Passkey smart wallet</span>${pill('ok', 'works')}</div><div><span>OpenZeppelin smart account</span>${pill('ok', 'works')}</div></div></div>
</div>
<div class="row2">
<div class="c"><span class="lab">Drop-in</span><h3>Moves anchors off Anchor Platform</h3><p>The same SEP endpoints and the same business-server callbacks. SDF's own reference server ran on Kassa without a code change, and 86 of 86 official tests pass.</p></div>
<div class="c"><span class="lab">Your bank, your token, your currency</span><h3>Plug in a real bank</h3><p>The practice desk uses a simulated bank. A real one is one small adapter. Any Stellar asset can be the token, and the payout currency can be any of the 24 Reflector prices.</p></div>
</div></div>
</div></section>

<section class="sec" id="proof"><div class="w">
<div class="head"><span class="num">05</span><div><span class="lab">Proof, not promises</span><h2 class="d">Look it up yourself</h2></div></div>
<p class="intro">Every claim on this page has a transaction or a file behind it. All on Stellar testnet unless it says mainnet.</p>
<div class="proof">
<div class="r h"><span>What we tested</span><span>Result</span><span>Evidence</span></div>
<div class="r"><span>USDC burned on Arc, minted on Stellar, paid to a bank</span>${pill('ok', '₦1,485 paid once')}${link(RUNS.mint)}</div>
<div class="r"><span>Steal from a practice vault with its real published key</span>${pill('no', 'Capped at 1,000')}${link(RUNS.refused)}</div>
<div class="r"><span>Pay 9.99 for a 10.00 cash-out</span>${pill('ok', 'Returned')}${link(RUNS.returned)}</div>
<div class="r"><span>Claim a payment of 30 after paying 1</span>${pill('no', 'Refused')}${link(RUNS.lie)}</div>
<div class="r"><span>Kill the server in the middle of a payout</span>${pill('ok', 'Paid once')}${link(RUNS.kill)}</div>
<div class="r"><span>Admin change signed with only one of the two keys</span>${pill('no', 'Refused')}<a class="hash" href="${REPO}/blob/main/deployments/guard.json">guard.json</a></div>
<div class="r"><span>SDF's official anchor test suite</span>${pill('ok', '86 / 86')}<a class="hash" href="${REPO}/blob/main/deployments/official-suite.txt">official-suite.txt</a></div>
<div class="r"><span><code>npx kassa-kit start</code> in an empty folder makes a new desk</span>${pill('ok', 'Vault deployed')}<a class="hash" href="${REPO}/blob/main/deployments/npx-start.txt">npx-start.txt</a></div>
<div class="r"><span>Naira rate from Reflector against a public feed (mainnet)</span>${pill('ok', '0.03% apart')}<a class="hash" href="/prices">/prices</a></div>
</div></div></section>

<section class="sec" style="background:var(--paper-2)"><div class="w">
<div class="head"><span class="num">06</span><div><span class="lab">Built and next</span><h2 class="d">What's done, what isn't</h2></div></div>
<p class="intro">Built during Stellar Hacks: Full Orbit, December 2026. Amber means not built yet.</p>
<div class="log2">
<div class="it"><span class="lab">25 Dec</span>${pill('ok', 'Built')}<div><h4>npx kassa-kit start</h4><p>One command makes a new desk on testnet: vault, admin keys, practice bank.</p></div></div>
<div class="it"><span class="lab">25 Dec</span>${pill('ok', 'Built')}<div><h4>Nothing stays stuck</h4><p>Unpaid requests expire after an hour; unmatched money goes back by itself.</p></div></div>
<div class="it"><span class="lab">24 Dec</span>${pill('ok', 'Built')}<div><h4>Quantum-safe admin</h4><p>The vault's admin is a guard contract that needs ML-DSA-65 and Ed25519.</p></div></div>
<div class="it"><span class="lab">24–25 Dec</span>${pill('ok', 'Built')}<div><h4>USDC from other chains, and the rate guard</h4><p>Circle CCTP v2 into Stellar, tested live from Arc. Reflector, RedStone and a public feed.</p></div></div>
<div class="it"><span class="lab">Next</span>${pill('wait', 'Not yet')}<div><h4>Base and Ethereum tested live</h4><p>Wired in and unit-tested, not yet run end to end like Arc.</p></div></div>
<div class="it"><span class="lab">Next</span>${pill('wait', 'Not yet')}<div><h4>A real bank and a second currency</h4><p>The adapter and the oracle are ready; no real bank is connected and only naira has run.</p></div></div>
<div class="it"><span class="lab">Next</span>${pill('wait', 'Not yet')}<div><h4>An audit</h4><p>Nobody has audited Kassa. Don't put real money on it yet.</p></div></div>
</div></div></section>

<section class="sec" id="faq"><div class="w faq">
<div><div class="head"><span class="num">07</span><div><span class="lab">Questions</span><h2 class="d">Before you ask</h2></div></div></div>
<div>
<details open><summary>Do I need a wallet to try it?</summary><p>No. The practice page makes a passkey wallet with your fingerprint or face, gives it practice money and walks you through a cash-out. To pay from another chain you need MetaMask with testnet USDC.</p></details>
<details><summary>Which tokens does it support?</summary><p>Each desk runs one Stellar token. Our live desks use Circle's USDC and a practice token. A business can point Kassa at any Stellar asset, including one it issues. USDC can also arrive from Arc, Base and Ethereum through Circle's CCTP.</p></details>
<details><summary>Which currencies can it pay out?</summary><p>We run naira. The rate guard reads Stellar's Reflector oracle, which prices 24 currencies including Kenyan shillings and South African rand, so another currency is a setting. Only naira has been run so far.</p></details>
<details><summary>Is the bank real?</summary><p>No. On the practice desks the bank is simulated and the money is testnet money. Everything on Stellar (the vault, the payments, the signatures, the oracle prices) is real.</p></details>
<details><summary>Which wallets work?</summary><p>Any wallet that speaks SEP-24 or SEP-6. We tested SDF's TypeScript wallet SDK, passkey smart wallets and OpenZeppelin smart accounts.</p></details>
<details><summary>Who is Kassa for?</summary><p>Businesses that move money between Stellar and bank accounts: fintechs, exchanges, remittance companies, and anchors on SDF's Anchor Platform today.</p></details>
<details><summary>Is it production-ready?</summary><p>No. It runs on testnet and has not been audited. The code, the tests and the live desks are public so anyone can check how far it goes.</p></details>
<details><summary>What does it cost?</summary><p>Nothing. It's open source under Apache-2.0. Our live desk runs on one small cloud machine.</p></details>
</div></div></section>

<section class="run"><div class="w">
<div><h2 class="d">Run your own anchor</h2><p>One command makes a desk on testnet: a vault, a till, admin keys and a practice bank. Point a wallet at it and cash out.</p>
<div class="ctas"><a class="btn y" href="${REPO}#readme">Read the guide</a><a class="btn" href="${REPO}">GitHub</a></div></div>
<div class="term"><span class="y">$</span> npx kassa-kit start
<span class="d2">Creating testnet accounts...</span>
<span class="d2">Creating the practice token and uploading the vault...</span>
<span class="d2">Making the quantum-safe admin (ML-DSA-65)...</span>
<span class="g">Done.</span> Vault: CBOBKF…VXTRL
Practice bank is open at http://localhost:8101
<span class="g">Kassa is open at http://localhost:8100</span></div>
</div></section>
<footer><div class="w"><span>Kassa · open source, Apache-2.0 · built for Stellar Hacks: Full Orbit</span><span><a href="/.well-known/stellar.toml">stellar.toml</a> · <a href="/desk">operator desk</a> · <a href="/rob">rob the desk</a></span></div></footer>
<script>
const fmt=n=>'₦'+n.toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2});
const set=(id,t)=>{const e=document.getElementById(id);if(e)e.textContent=t};
async function rate(first){try{const p=await (await fetch('/prices')).json();const q=Number(p.quoting);if(!q)return;const out=Math.round(99*q*100)/100;
set('rate',fmt(q));set('rate2',fmt(q));set('rate3',fmt(q));set('out',fmt(out));set('out2',fmt(out));set('out3',fmt(out).slice(1));
if(!first){const e=document.getElementById('rate');e.classList.add('flash');setTimeout(()=>e.classList.remove('flash'),700)}}catch{}}
rate(true);setInterval(rate,30000);
document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>{navigator.clipboard.writeText(b.dataset.copy);b.textContent='Copied';setTimeout(()=>b.textContent='Copy',1500)});
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){const i=[...e.target.parentNode.children].indexOf(e.target);setTimeout(()=>e.target.classList.add('in'),i*80);io.unobserve(e.target)}}));
document.querySelectorAll('.reveal').forEach(e=>io.observe(e));
</script>
</body></html>`;
}
