// "Pay from another chain": the part of the cash-out page that lets a customer
// burn USDC on an EVM chain with their browser wallet (MetaMask or any EIP-1193
// wallet). No library: the two calls are encoded by hand, and Kassa supplies
// every value (see GET /cctp/:id).
import type { Transfer } from './store.ts';

export function cctpBlock(t: Transfer) {
  return `<section id="cctp" aria-labelledby="cctp-title">
<h2 id="cctp-title">Or pay from another chain</h2>
<p>Hold USDC on Arc, Base or Ethereum? Burn it there and Circle mints it on Stellar, straight to this cash-out. No bridge, no swap.</p>
<label for="cctp-chain">Your USDC is on</label>
<select id="cctp-chain"></select>
<button id="cctp-pay" type="button">Pay with my wallet</button>
<div id="cctp-wallets" role="group" aria-label="Pick a wallet" hidden></div>
<button id="cctp-change" type="button" class="cctp-link" hidden>Use another wallet</button>
<p id="cctp-status" role="status"></p>
</section>
<style>
#cctp-wallets{display:grid;gap:8px;margin:12px 0 0}#cctp-wallets[hidden],#cctp-change[hidden]{display:none}
#cctp-wallets button{display:flex;align-items:center;gap:10px;width:100%;margin:0;justify-content:flex-start;background:var(--card);color:var(--ink);border:1px solid var(--line-2);font-weight:600}
#cctp-wallets img{width:24px;height:24px;border-radius:6px}
.cctp-link{background:none!important;border:0!important;color:var(--muted)!important;padding:8px 0!important;text-decoration:underline;font-size:13.5px;width:auto!important;margin:4px 0 0!important}
</style>
<script type="module">
const id = ${JSON.stringify(t.id)};
const $ = (s) => document.querySelector(s);
const say = (text) => { $('#cctp-status').textContent = text; };
const info = await (await fetch('/cctp/' + id)).json();
for (const s of info.sources) $('#cctp-chain').append(new Option(s.name, s.domain));
// Each chain is its own start: changing it clears what the last one said.
$('#cctp-chain').addEventListener('change', () => say(''));

const word = (hex) => hex.replace(/^0x/, '').padStart(64, '0');
const uint = (n) => word(BigInt(n).toString(16));
const calldata = {
  approve: (spender, amount) => '0x095ea7b3' + word(spender) + uint(amount),
  allowance: (owner, spender) => '0xdd62ed3e' + word(owner) + word(spender),
  balance: (owner) => '0x70a08231' + word(owner),
  // depositForBurnWithHook(uint256,uint32,bytes32,address,bytes32,uint256,uint32,bytes)
  burn: (s) => {
    const hook = info.hook_data.replace(/^0x/, '');
    const padded = hook.padEnd(Math.ceil(hook.length / 64) * 64, '0');
    return '0x779b432d' + uint(info.amount) + uint(info.destination_domain) + word(info.mint_recipient) + word(s.usdc)
      + word(info.destination_caller) + uint(info.max_fee) + uint(info.min_finality_threshold)
      + uint(8 * 32) + uint(hook.length / 2) + padded;
  },
};

// Every installed wallet announces itself (EIP-6963). window.ethereum is only whichever loaded last, so it is the fallback.
const wallets = new Map();
let chosen;
addEventListener('eip6963:announceProvider', (e) => { const d = e.detail; if (d?.info?.uuid && d.provider) wallets.set(d.info.rdns || d.info.uuid, d); });
dispatchEvent(new Event('eip6963:requestProvider'));
function pick() {
  const box = $('#cctp-wallets');
  box.replaceChildren(...[...wallets.values()].map((w) => {
    const b = document.createElement('button'); b.type = 'button';
    if (/^data:image\\//.test(w.info.icon ?? '')) { const i = document.createElement('img'); i.src = w.info.icon; i.alt = ''; b.append(i); }
    b.append(w.info.name);
    b.onclick = () => { chosen = w; box.hidden = true; $('#cctp-pay').hidden = false; $('#cctp-pay').textContent = 'Pay with ' + w.info.name; $('#cctp-change').hidden = false; pay(w.provider); };
    return b;
  }));
  box.hidden = false; $('#cctp-pay').hidden = true; $('#cctp-change').hidden = true;
  say('Pick the wallet that holds your USDC.');
}
$('#cctp-change').addEventListener('click', pick);

async function receipt(eth, hash) {
  for (;;) {
    const r = await eth.request({ method: 'eth_getTransactionReceipt', params: [hash] });
    if (r) { if (r.status !== '0x1') throw new Error('the transaction failed on ' + hash); return r; }
    await new Promise((done) => setTimeout(done, 2000));
  }
}

async function watch() {
  for (;;) {
    const r = await fetch('/cctp/' + id);
    if (!r.ok) { say('Paid. This page will show the payout when it is done.'); setTimeout(() => location.reload(), 4000); return; }
    const burn = (await r.json()).burns.at(-1);
    if (burn?.state === 'minted') { say('Circle minted your USDC on Stellar (' + burn.stellar_tx + '). The bank payout is on its way.'); setTimeout(() => location.reload(), 4000); return; }
    if (burn?.state === 'refused') { say('Kassa refused this burn: ' + burn.note); return; }
    say(burn?.note ? 'Waiting: ' + burn.note : 'Waiting for Circle to confirm the burn. This takes a few seconds on testnets, longer on Ethereum.');
    await new Promise((done) => setTimeout(done, 5000));
  }
}

$('#cctp-pay').addEventListener('click', () => {
  if (chosen) return pay(chosen.provider);
  if (wallets.size > 1) return pick();
  const only = [...wallets.values()][0]?.provider ?? window.ethereum;
  if (!only) return say('Open this page in a browser with a wallet such as MetaMask.');
  pay(only);
});

async function pay(eth) {
  const s = info.sources.find((x) => String(x.domain) === $('#cctp-chain').value);
  try {
    $('#cctp-pay').disabled = $('#cctp-change').disabled = true;
    say('Approve the connection in your wallet…');
    const [from] = await eth.request({ method: 'eth_requestAccounts' });
    const chainId = '0x' + s.chainId.toString(16);
    try {
      await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
    } catch (error) {
      if (error.code !== 4902) throw error;
      await eth.request({ method: 'wallet_addEthereumChain', params: [{ chainId, chainName: s.name, rpcUrls: [s.rpc],
        nativeCurrency: s.domain === 26 ? { name: 'USDC', symbol: 'USDC', decimals: 18 } : { name: 'Ether', symbol: 'ETH', decimals: 18 },
        blockExplorerUrls: [s.explorer.replace(/tx\\/$/, '')] }] });
    }
    const usdc = Number(info.amount) / 1e6;
    const held = BigInt(await eth.request({ method: 'eth_call', params: [{ to: s.usdc, data: calldata.balance(from) }, 'latest'] }));
    if (held < BigInt(info.amount)) {
      return say('Your wallet holds ' + Number(held) / 1e6 + ' USDC on ' + s.name + ' and this needs ' + usdc + '. Get free testnet USDC at faucet.circle.com (pick ' + s.name + '), or choose the chain where your USDC is.');
    }
    const allowed = BigInt(await eth.request({ method: 'eth_call', params: [{ to: s.usdc, data: calldata.allowance(from, s.tokenMessenger) }, 'latest'] }));
    if (allowed < BigInt(info.amount)) {
      say('1 of 2: approve ' + usdc + ' USDC in your wallet (lets Circle take it for the burn).');
      await receipt(eth, await eth.request({ method: 'eth_sendTransaction', params: [{ from, to: s.usdc, data: calldata.approve(s.tokenMessenger, info.amount) }] }));
    }
    say(allowed < BigInt(info.amount) ? '2 of 2: burn ' + usdc + ' USDC for Stellar in your wallet.' : 'Your wallet already allowed this on ' + s.name + ', so one step: burn ' + usdc + ' USDC for Stellar in your wallet.');
    const hash = await eth.request({ method: 'eth_sendTransaction', params: [{ from, to: s.tokenMessenger, data: calldata.burn(s) }] });
    await receipt(eth, hash);
    await fetch('/cctp/' + id, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ source_domain: s.domain, burn_tx: hash }) });
    await watch();
  } catch (error) {
    say(error.code === 4001 ? 'You cancelled in your wallet.' : 'That did not work: ' + (error.message ?? error));
  } finally {
    $('#cctp-pay').disabled = $('#cctp-change').disabled = false;
  }
}
if (info.burns.length) watch();
</script>`;
}
