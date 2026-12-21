// 顧客頁與店家頁共用：錢包、合約讀寫、後端 API
const SEPOLIA = "0xaa36a7";
const el = id => document.getElementById(id);
let config = null, account = null;

const word = n => BigInt(n).toString(16).padStart(64, "0");
const addrWord = a => a.slice(2).toLowerCase().padStart(64, "0");
const short = a => a.slice(0, 6) + "…" + a.slice(-4);
const eth = wei => (Number(BigInt(wei)) / 1e18).toString() + " ETH";
const tx = hash => "https://sepolia.etherscan.io/tx/" + hash;

// 合約回傳的英文錯誤訊息對照
const REASONS = {
  "Wrong price": "金額不符", "Sold out": "已售完", "Wallet limit reached": "已達你的購買上限",
  "Sale ended": "販售期間已結束", "Already a member": "你已經是會員", "Staff only": "只有店家或店員可以核銷",
  "Already redeemed": "這張券已經兌換", "Voucher expired": "預購券已過取貨期限",
  "Not signed by holder": "簽章不是目前持券人", "Nothing to claim": "沒有可提領的分潤",
  "EnforcedPause": "店家目前暫停中", "0xd93c0665": "店家目前暫停中",
  "Redeemed voucher cannot move": "已兌換的券不能轉讓",
  "0x118cdaa7": "只有店主可以操作", "0x7e273289": "沒有這個 Token ID"
};

function say(text, hash) {
  const box = el("status");
  box.textContent = text + " ";
  if (hash) {
    const a = document.createElement("a");
    a.href = tx(hash); a.target = "_blank"; a.rel = "noopener"; a.textContent = "查看交易";
    box.appendChild(a);
  }
}

function explain(e) {
  if (e && e.code === 4001) return "你已取消。";
  const raw = [e && e.message, e && e.data && e.data.message,
    e && e.data && (typeof e.data === "string" ? e.data : e.data.data)].filter(Boolean).join(" ");
  const key = Object.keys(REASONS).find(k => raw.includes(k));
  return key ? REASONS[key] : (e && e.message) || String(e);
}

async function api(path, body) {
  const r = await fetch(path, body ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  } : undefined);
  const data = await r.json();
  if (!r.ok) {
    const key = Object.keys(REASONS).find(k => String(data.error).includes(k));
    throw new Error(key ? REASONS[key] : data.error);
  }
  return data;
}

async function connect() {
  if (!window.ethereum) throw new Error("找不到 MetaMask，請用裝有 MetaMask 的瀏覽器開啟。");
  [account] = await ethereum.request({ method: "eth_requestAccounts" });
  if (await ethereum.request({ method: "eth_chainId" }) !== SEPOLIA) {
    await ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: SEPOLIA }] });
  }
  if (await ethereum.request({ method: "eth_chainId" }) !== SEPOLIA) throw new Error("請切換到 Sepolia");
  return account;
}

async function call(name, args = "") {
  const out = await ethereum.request({
    method: "eth_call",
    params: [{ to: config.contractAddress, data: config.selectors[name] + args }, "latest"]
  });
  return out.slice(2);
}

// 送出交易：先模擬一次，會失敗就直接說原因，不讓使用者白付 Gas
async function send(name, args = "", value = 0n) {
  await connect();
  const request = { from: account, to: config.contractAddress, data: config.selectors[name] + args,
    value: "0x" + value.toString(16) };
  await ethereum.request({ method: "eth_call", params: [request, "latest"] });
  say("請在 MetaMask 確認…");
  const hash = await ethereum.request({ method: "eth_sendTransaction", params: [request] });
  say("交易已送出，等待上鏈…", hash);
  for (let i = 0; i < 80; i++) {
    const receipt = await ethereum.request({ method: "eth_getTransactionReceipt", params: [hash] });
    if (receipt) {
      if (receipt.status !== "0x1") throw new Error("交易失敗");
      say("完成。", hash);
      return { hash, receipt };
    }
    await new Promise(done => setTimeout(done, 3000));
  }
  throw new Error("等待逾時，請到 Etherscan 查看，先不要重複送出。");
}

// 把按鈕動作包起來：執行中停用按鈕、錯誤顯示在下方
function action(button, fn) {
  button.addEventListener("click", async () => {
    button.disabled = true;
    try { await fn(); } catch (e) { say(explain(e)); }
    finally { button.disabled = button.dataset.off === "1"; }  // 依規則該停用的按鈕維持停用
  });
}

async function loadConfig() {
  config = await api("/api/config");
  return config;
}
