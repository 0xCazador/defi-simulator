/**
 * @jest-environment node
 */
import type { NextApiRequest, NextApiResponse } from "next";

import shareHandler from "../../pages/api/share";
import { devOnlyRoute } from "../../utils/devOnlyRoute";
import { createRateLimiter } from "../../utils/rateLimit";
import {
  isShareableAddress,
  validateSharePayload,
} from "../../utils/shareCard";

// The macro needs Babel at build time; nothing under test here uses its output.
jest.mock("@lingui/core/macro", () => ({ t: () => () => "" }));

jest.mock("../../utils/shareStore", () => ({
  putShare: jest.fn(async () => "abcdefghij"),
}));

const card = {
  v: 1,
  k: "liq",
  a: "0x87cCC67f0c1b67745989542152DD4acff3841CD6",
  m: "ETHEREUM_V3",
  mt: "Ethereum v3",
  ni: "ethereum",
  asOf: 1_760_000_000,
  hf: 1.5,
  sim: false,
  drops: [{ s: "WETH", from: 3000, to: 2000, pct: -33 }],
};

const call = async (
  handler: any,
  req: Partial<NextApiRequest>,
): Promise<{ status: number; body: any }> => {
  const result = { status: 0, body: undefined as any };
  const res: any = {
    setHeader: () => res,
    status: (code: number) => {
      result.status = code;
      return res;
    },
    json: (body: any) => {
      result.body = body;
      return res;
    },
    send: (body: any) => {
      result.body = body;
      return res;
    },
  };
  await handler(req as NextApiRequest, res as NextApiResponse);
  return result;
};

const mint = (headers: Record<string, string>, body: any = { card }) =>
  call(shareHandler, {
    method: "POST",
    headers: { host: "defisim.xyz", ...headers },
    body,
  });

describe("share payload validation", () => {
  const withDrop = (s: string) => ({
    card: { ...card, drops: [{ ...card.drops[0], s }] },
  });

  it.each([
    "WETH",
    "USD₮0",
    "1INCH",
    "USDC.e",
    "BTC.b",
    "PT-sUSDE-25SEP2025",
    "PT Ethena sUSDE 25SEP2025",
  ])("accepts the token symbol %s", (symbol) => {
    expect(validateSharePayload(withDrop(symbol))).not.toBeNull();
  });

  it.each([
    "claim-airdrop.com",
    "https://evil.example",
    "Claim your airdrop: evil",
    "../../../etc/passwd",
    "<script>",
    "x".repeat(41),
  ])("rejects %s as a token symbol", (symbol) => {
    expect(validateSharePayload(withDrop(symbol))).toBeNull();
  });

  it.each([
    ["mt", "Visit evil.com to claim"],
    ["ni", "../../secrets/logo"],
    ["m", "not a market"],
    ["a", "claim-airdrop.com"],
    ["asOf", 1e300],
  ])("rejects a card whose %s is %s", (field, value) => {
    expect(
      validateSharePayload({ card: { ...card, [field]: value } }),
    ).toBeNull();
  });

  it("drops fields it doesn't know", () => {
    const clean = validateSharePayload({
      card: { ...card, hidden: "data" },
      simOps: [{ op: "addReserve", s: "WETH", hidden: "data" }],
      expect: { positions: [], hidden: "data" },
      hidden: "data",
    });
    expect(clean).not.toBeNull();
    expect(JSON.stringify(clean)).not.toContain("hidden");
  });

  it("only shares addresses the app can open", () => {
    expect(isShareableAddress("stani.eth")).toBe(true);
    expect(isShareableAddress(card.a)).toBe(true);
    expect(isShareableAddress("evil.com")).toBe(false);
  });
});

describe("POST /api/share", () => {
  const sameOrigin = { origin: "https://defisim.xyz" };

  it("mints for the app itself", async () => {
    const res = await mint({ ...sameOrigin, "x-nf-client-connection-ip": "1" });
    expect(res).toEqual({ status: 200, body: { id: "abcdefghij" } });
  });

  it("refuses requests with a foreign or missing origin", async () => {
    expect((await mint({ origin: "https://evil.example" })).status).toBe(403);
    expect((await mint({})).status).toBe(403);
  });

  it("limits each client separately", async () => {
    const from = (ip: string) =>
      mint({ ...sameOrigin, "x-nf-client-connection-ip": ip });
    for (let i = 0; i < 20; i += 1) await from("2");
    expect((await from("2")).status).toBe(429);
    expect((await from("3")).status).toBe(200);
  });
});

describe("createRateLimiter", () => {
  it("resets after the window and stays within its key budget", () => {
    const allow = createRateLimiter({ limit: 1, windowMs: 100, maxKeys: 2 });
    expect(allow("a", 0)).toBe(true);
    expect(allow("a", 50)).toBe(false);
    expect(allow("a", 100)).toBe(true);
    expect(allow("b", 100)).toBe(true);
    expect(allow("c", 100)).toBe(true); // evicts "a", the oldest
    expect(allow("b", 110)).toBe(false);
  });
});

describe("devOnlyRoute", () => {
  const inner = jest.fn((_req: any, res: any) => res.status(200).json({}));

  it("answers 404 in production without running the handler", async () => {
    const env = jest.replaceProperty(process, "env", {
      ...process.env,
      NODE_ENV: "production",
    });
    expect((await call(devOnlyRoute(inner as any), {})).status).toBe(404);
    expect(inner).not.toHaveBeenCalled();
    env.restore();
    expect((await call(devOnlyRoute(inner as any), {})).status).toBe(200);
  });
});
