import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_KEY = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').replace(/\s+/g,'');
const USDT_WALLET_RAW = process.env.NEXT_PUBLIC_USDT_WALLET || '';

const PLAN_USD_PRICES: Record<string, number> = {
  monthly: 12,
  yearly: 79,
  founder: 149,
};

const PLAN_ZAR_PRICES: Record<string, number> = {
  monthly: 222,
  yearly: 1462,
  founder: 2757,
};

function sbHeaders() {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  };
}

function extractWalletAddress(raw: string): string {
  const trcMatch = raw.match(/T[1-9A-HJ-NP-Za-km-z]{33}/);
  if (trcMatch) return trcMatch[0];
  const evmMatch = raw.match(/0x[a-fA-F0-9]{40}/);
  if (evmMatch) return evmMatch[0].toLowerCase();
  return raw.trim();
}

async function verifyOnChainCrypto(
  txHashRaw: string,
  expectedUsd: number
): Promise<{ verified: boolean; reason: string }> {
  const cleanHash = txHashRaw.trim().replace(/^0x/i, '');
  const targetWallet = extractWalletAddress(USDT_WALLET_RAW);

  if (!targetWallet) {
    return {
      verified: false,
      reason: 'Crypto wallet address not yet configured on server; queued for Founder review.',
    };
  }

  // 1. Check TRON (TRC-20 USDT) via TronGrid public API
  if (/^[a-fA-F0-9]{64}$/.test(cleanHash) && targetWallet.startsWith('T')) {
    try {
      const res = await fetch(
        `https://trongrid.io{cleanHash}/events`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          data?: Array<{
            event_name?: string;
            result?: { to?: string; value?: string };
          }>;
        };
        const events = json.data || [];
        for (const ev of events) {
          if (ev.event_name === 'Transfer' && ev.result?.value) {
            const amountUsdt = Number(ev.result.value) / 1_000_000;
            if (amountUsdt >= expectedUsd * 0.95) {
              return {
                verified: true,
                reason: `On-chain TRON USDT transfer confirmed (~$${amountUsdt.toFixed(2)}).`,
              };
            }
          }
        }
      }
    } catch {
      // Fall through to EVM check
    }
  }

  // 2. Check BNB Smart Chain (BEP-20) & Polygon public RPCs
  const evmTx = txHashRaw.trim().startsWith('0x')
    ? txHashRaw.trim()
    : `0x${cleanHash}`;
  if (/^0x[a-fA-F0-9]{64}$/.test(evmTx)) {
    const rpcs = [
      { name: 'BNB Smart Chain', url: 'https://binance.org' },
      { name: 'Polygon', url: 'https://polygon-rpc.com' },
    ];
    for (const chain of rpcs) {
      try {
        const rpcRes = await fetch(chain.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'eth_getTransactionReceipt',
            params: [evmTx],
          }),
          cache: 'no-store',
        });
        if (rpcRes.ok) {
          const data = (await rpcRes.json()) as {
            result?: {
              status?: string;
              logs?: Array<{ topics?: string[]; data?: string }>;
            };
          };
          const receipt = data.result;
          if (receipt && receipt.status === '0x1' && Array.isArray(receipt.logs)) {
            const paddedTarget = targetWallet.replace(/^0x/i, '').toLowerCase().padStart(64, '0');
            for (const log of receipt.logs) {
              if (
                Array.isArray(log.topics) &&
                log.topics.length >= 3 &&
                log.topics[2]?.toLowerCase().endsWith(paddedTarget) &&
                log.data
              ) {
                const rawUnits = BigInt(log.data);
                const as18 = Number(rawUnits) / 1e18;
                const as6 = Number(rawUnits) / 1e6;
                const usdPaid = as18 >= 1 && as18 < 1_000_000 ? as18 : as6;
                if (usdPaid >= expectedUsd * 0.95) {
                  return {
                    verified: true,
                    reason: `On-chain ${chain.name} USDT/USDC transfer confirmed (~$${usdPaid.toFixed(2)}).`,
                  };
                }
              }
            }
          }
        }
      } catch {
        // Try next chain
      }
    }
  }

  return {
    verified: false,
    reason: 'Transaction not yet confirmed on-chain or amount/address mismatch; queued for Founder review.',
  };
}

async function verifyReceiptWithGemini(
  paymentMethod: string,
  referenceCode: string,
  expectedZar: number,
  receiptBase64?: string,
  receiptMimeType?: string
): Promise<{ verified: boolean; confidence: number; reason: string }> {
  if (paymentMethod === 'VOUCHER_1V_OTT') {
    const digitsOnly = referenceCode.replace(/\D/g, '');
    if (digitsOnly.length < 12 || digitsOnly.length > 20) {
      return {
        verified: false,
        confidence: 0,
        reason: 'Voucher PIN must be a valid 12 to 20 digit 1Voucher or OTT Voucher code.',
      };
    }
  }

  if (!receiptBase64 || !receiptMimeType) {
    return {
      verified: false,
      confidence: 0.4,
      reason: 'Reference recorded without receipt image; queued for quick Founder confirmation.',
    };
  }

  if (!process.env.GEMINI_API_KEY) {
    return {
      verified: false,
      confidence: 0.5,
      reason: 'Proof image attached; queued for Founder verification.',
    };
  }

  try {
    const ai = new GoogleGenAI({});
    const prompt = `You are a strict financial payment verification AI for AscendAI (South Africa).
Analyze this uploaded payment proof image for method "${paymentMethod}" with user-entered reference "${referenceCode}" and expected amount ~R${expectedZar} ZAR.
Check:
1. Is this a genuine South African bank proof of payment (Bank Zero, Mukuru, Capitec, FNB, Standard Bank, Nedbank, Absa) OR a genuine 1Voucher / OTT Voucher slip/SMS?
2. Does it show a completed/paid status (not a draft or failed transaction)?
3. Does the amount match at least R${Math.round(expectedZar * 0.9)} ZAR (or show a valid voucher value)?
4. Are there any signs of crude digital tampering?

Respond ONLY with strict JSON:
{"verified": boolean, "confidence": number_between_0_and_1, "reason": "one short clear sentence"}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                data: receiptBase64,
                mimeType: receiptMimeType,
              },
            },
          ],
        },
      ],
    });

    const text = (response.text || '').trim();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as {
        verified?: boolean;
        confidence?: number;
        reason?: string;
      };
      const conf = Number(parsed.confidence || 0);
      const isValid = Boolean(parsed.verified) && conf >= 0.85;
      return {
        verified: isValid,
        confidence: conf,
        reason: parsed.reason || (isValid ? 'Receipt verified by AI.' : 'Queued for Founder review.'),
      };
    }
  } catch {
    // Fallback to manual queue on AI error
  }

  return {
    verified: false,
    confidence: 0.5,
    reason: 'Proof uploaded; queued for Founder confirmation.',
  };
}

async function activateUserPlanInSupabase(email: string, planKey: string): Promise<number | undefined> {
  if (!SUPABASE_URL || !SUPABASE_KEY) return undefined;
  const durationMs =
    planKey === 'monthly'
      ? 30 * 24 * 60 * 60 * 1000
      : planKey === 'yearly'
      ? 365 * 24 * 60 * 60 * 1000
      : undefined;
  const planExpiresAt = durationMs ? Date.now() + durationMs : undefined;

  const getRes = await fetch(
    `${SUPABASE_URL}/rest/v1/ascend_users?email=eq.${encodeURIComponent(email)}&select=*`,
    { headers: sbHeaders(), cache: 'no-store' }
  );
  const rows = getRes.ok
    ? ((await getRes.json()) as Array<{ vault_payload?: Record<string, unknown> }>)
    : [];
  const existingPayload = rows[0]?.vault_payload || {};

  await fetch(`${SUPABASE_URL}/rest/v1/ascend_users`, {
    method: 'POST',
    headers: {
      ...sbHeaders(),
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({
      email,
      plan: planKey,
      credits: 999999,
      is_banned: false,
      vault_payload: {
        ...existingPayload,
        plan: planKey,
        creditsRemaining: 999999,
        planExpiresAt,
      },
      updated_at: new Date().toISOString(),
    }),
  });

  return planExpiresAt;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      user_email?: string;
      plan_requested?: string;
      payment_method?: string;
      reference_code?: string;
      receipt_base64?: string;
      receipt_mime_type?: string;
    };

    const email = (body.user_email || '').trim().toLowerCase();
    const planKey = (body.plan_requested || 'monthly').trim().toLowerCase();
    const paymentMethod = (body.payment_method || '').trim();
    const referenceCode = (body.reference_code || '').trim();

    if (!email || !referenceCode || !paymentMethod) {
      return NextResponse.json(
        { ok: false, error: 'Missing email, payment method, or reference code.' },
        { status: 400 }
      );
    }

    if (!SUPABASE_URL || !SUPABASE_KEY) {
      return NextResponse.json(
        { ok: false, error: 'Cloud database not configured.' },
        { status: 500 }
      );
    }
   // 1. Prevent duplicate reuse of any previously submitted reference/TxID
  try {
      const dupRes = await fetch(
        `${SUPABASE_URL}/rest/v1/ascend_upgrade_requests?reference_code=eq.${encodeURIComponent(referenceCode)}&select=id,status`,
        { headers: sbHeaders(), cache: 'no-store' }
      );
      if (dupRes.ok) {
        const existing = (await dupRes.json()) as Array<{ id: string; status: string }>;
        if (existing.length > 0) {
          return NextResponse.json(
            {
              ok: false,
              error: 'This transaction reference or voucher PIN has already been submitted.',
            },
            { status: 409 }
          );
        }
      }
    } catch {
      // Continue safely if duplicate lookup had a transient network hiccup
    }

    const expectedUsd = PLAN_USD_PRICES[planKey] ?? 12;
    const expectedZar = PLAN_ZAR_PRICES[planKey] ?? 222;

    let autoApproved = false;
    let verificationNote = '';

    if (paymentMethod === 'CRYPTO_USDT') {
      const chainCheck = await verifyOnChainCrypto(referenceCode, expectedUsd);
      autoApproved = chainCheck.verified;
      verificationNote = chainCheck.reason;
    } else {
      const aiCheck = await verifyReceiptWithGemini(
        paymentMethod,
        referenceCode,
        expectedZar,
        body.receipt_base64,
        body.receipt_mime_type
      );
      autoApproved = aiCheck.verified;
      verificationNote = aiCheck.reason;
    }

    const status = autoApproved ? 'APPROVED' : 'PENDING';

  // 2. Record the upgrade request in Supabase
try {
   const insertRes = await fetch(`${SUPABASE_URL}/rest/v1/ascend_upgrade_requests`, {
     method: 'POST',
     headers: sbHeaders(),
     body: JSON.stringify({
       user_email: email,
       plan_requested: planKey.toUpperCase(),
       payment_method: paymentMethod,
       reference_code: referenceCode,
       status,
     }),
   });
   if (!insertRes.ok) {
     const errBody = await insertRes.text();
     return NextResponse.json(
       { ok: false, error: `Database error (${insertRes.status}): ${errBody}` },
       { status: 500 }
     );
   }
} catch (dbErr: unknown) {
   const detail = dbErr instanceof Error ? dbErr.message : String(dbErr);
   return NextResponse.json(
     { ok: false, error: `Supabase connection error: ${detail}` },
     { status: 500 }
   );
}

    // 3. If auto-verified, immediately activate Pro in Supabase
    let planExpiresAt: number | undefined;
    if (autoApproved) {
      planExpiresAt = await activateUserPlanInSupabase(email, planKey);
    }

    return NextResponse.json({
      ok: true,
      autoApproved,
      status,
      plan: planKey,
      planExpiresAt,
      message: autoApproved
        ? `Payment verified automatically! ${verificationNote} Your ${planKey.toUpperCase()} plan is active immediately.`
        : `Submitted to Founder Queue. ${verificationNote}`,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unexpected verification error.';
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

 


 
