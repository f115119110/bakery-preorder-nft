// 公開版沒有後端：直接向 Sepolia 公開節點讀取鏈上資料
const PUBLIC_CONFIG = {
  "contractAddress": "0x043da5d12b140e04d1f506d4095b8d192fb90023",
  "gateway": "https://gateway.pinata.cloud",
  "imageCid": "bafkreicrmhclqiu7iio6qsp4hvdgbfeviotasfyzlhe4hujnd2l5cf3fgu",
  "metadataCid": "bafkreicvfo33h6fmovcjpyffz327tnhmm27b4dyoabjl5upuepwkfwpatq",
  "selectors": {
    "join": "0xb688a363",
    "buy": "0xa6f2ae3a",
    "claim": "0x4e71d92d",
    "pause": "0x8456cb59",
    "unpause": "0x3f4ba83a",
    "setPartner": "0xa16d5960",
    "setStaff": "0x328d13e3",
    "redeem": "0xe77c646d",
    "redeemDigest": "0x6f6a4859",
    "isMember": "0xa230c524",
    "tierOf": "0xc8f74bb8",
    "priceOf": "0xb95ed06f",
    "limitOf": "0x546a2ca4",
    "boughtBy": "0x5e3ffee6",
    "points": "0x358b8166",
    "earnings": "0x543fd313",
    "isStaff": "0xcb510e97",
    "totalSold": "0x9106d7ba",
    "totalRedeemed": "0xf35dad40",
    "totalRevenue": "0xbf2d9e0b",
    "totalMembers": "0x76e92559",
    "paused": "0x5c975abb",
    "partner": "0xbe10862b",
    "owner": "0x8da5cb5b",
    "redeemDeadline": "0x8899f311",
    "voucherInfo": "0x7841ee9c"
  },
  "chainId": 11155111,
  "slots": []
};
const RPC = "https://ethereum-sepolia-rpc.publicnode.com";

async function rpc(method, params) {
  const r = await fetch(RPC, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const out = await r.json();
  if (out.error) throw new Error(explain(out.error));
  return out.result;
}
const chain = async (name, args = "") => (await rpc("eth_call",
  [{ to: config.contractAddress, data: config.selectors[name] + args }, "latest"])).slice(2);
const uint = (hex, i = 0) => BigInt("0x" + (hex.slice(i * 64, (i + 1) * 64) || "0"));
const addr = (hex, i = 0) => "0x" + hex.slice(i * 64 + 24, (i + 1) * 64);

async function dashboard() {
  const names = ["totalSold", "totalRedeemed", "totalMembers", "totalRevenue", "paused", "redeemDeadline", "owner", "partner"];
  const [sold, redeemed, members, revenue, paused, deadline, owner, partner] = await Promise.all(names.map(n => chain(n)));
  const earn = async a => uint(await chain("earnings", addrWord(a))).toString();
  const vouchers = await Promise.all(Array.from({ length: Number(uint(sold)) }, async (_, i) => {
    const out = await chain("voucherInfo", word(i + 1));
    return { id: i + 1, holder: addr(out), redeemedAt: Number(uint(out, 1)), reservation: null, code: null };
  }));
  return { sold: Number(uint(sold)), redeemed: Number(uint(redeemed)), members: Number(uint(members)),
    revenueWei: uint(revenue).toString(), paused: uint(paused) === 1n, deadline: Number(uint(deadline)),
    owner: addr(owner), partner: addr(partner), ownerEarningsWei: await earn(addr(owner)),
    partnerEarningsWei: await earn(addr(partner)), vouchers, plan: [] };
}

api = async path => path === "/api/config" ? PUBLIC_CONFIG : dashboard();
