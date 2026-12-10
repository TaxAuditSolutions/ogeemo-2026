import { onCall, onRequest, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { createHmac, timingSafeEqual } from "crypto";

const REGION = "us-central1";

async function resolveCallerOrg(uid: string): Promise<{ orgId: string; accessLevel: string }> {
  const db = getFirestore();
  const userSnap = await db.collection("users").doc(uid).get();
  const data = userSnap.data();
  const orgId = typeof data?.orgId === "string" ? data.orgId.trim() : "";
  const accessLevel = typeof data?.accessLevel === "string" ? data.accessLevel : "viewer";
  if (!orgId) {
    throw new HttpsError("failed-precondition", "Your user profile is not linked to an organization.");
  }
  return { orgId, accessLevel };
}

export const prefillHelcimApplication = onCall({ region: REGION, timeoutSeconds: 60 }, async (request) => {
  if (!request.auth?.uid) {
    throw new HttpsError("unauthenticated", "Please sign in to start Helcim onboarding.");
  }

  const { orgId } = await resolveCallerOrg(request.auth.uid);
  const db = getFirestore();
  const connectedAccountId = `ogeemo_org_${orgId.replace(/[^a-zA-Z0-9_-]/g, "")}_${Date.now()}`;
  const payload = request.data?.payload ?? {};

  const partnerToken = (process.env.HELCIM_PARTNER_TOKEN || "").trim();
  const partnerPublicToken = (process.env.HELCIM_PARTNER_PUBLIC_TOKEN || "").trim();

  let submittedToHelcimApi = false;
  let handoffUrl = "https://hub.helcim.com/signup/";
  let isFallback = true;

  if (partnerToken) {
    try {
      const response = await fetch("https://api.helcim.com/v2/applications/prefill", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-token": partnerToken,
        },
        body: JSON.stringify({
          ...payload,
          connectedAccountId,
        }),
      });

      if (response.status === 201 || response.ok) {
        submittedToHelcimApi = true;
        if (partnerPublicToken) {
          const qs = new URLSearchParams({ pt: partnerPublicToken, cid: connectedAccountId });
          handoffUrl = `https://hub.helcim.com/signup/register?${qs.toString()}`;
          isFallback = false;
        }
      }
    } catch (err) {
      console.warn("[Helcim Prefill] Partner API call failed, using direct signup fallback.", err);
    }
  }

  await db
    .collection("organizations")
    .doc(orgId)
    .collection("integrations")
    .doc("helcim")
    .set(
      {
        provider: "helcim",
        connectedAccountId,
        status: "PENDING_REGISTRATION",
        submittedToHelcimApi,
        businessOperatingName: payload.businessOperatingName || "",
        emailAddress: payload.emailAddress || "",
        currency: payload.currency || "CAD",
        country: payload.country || "CA",
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: request.auth.uid,
      },
      { merge: true },
    );

  return {
    connectedAccountId,
    status: "PENDING_REGISTRATION",
    handoffUrl,
    isFallback,
    submittedToHelcimApi,
  };
});

export const verifyHelcimConnection = onCall({ region: REGION, timeoutSeconds: 60 }, async (request) => {
  if (!request.auth?.uid) {
    throw new HttpsError("unauthenticated", "Please sign in to connect your Helcim API token.");
  }

  const apiToken = typeof request.data?.apiToken === "string" ? request.data.apiToken.trim() : "";
  if (!apiToken) {
    throw new HttpsError("invalid-argument", "Please paste your Helcim Merchant API Token.");
  }

  const { orgId } = await resolveCallerOrg(request.auth.uid);
  const testRes = await fetch("https://api.helcim.com/v2/connection-test", {
    method: "GET",
    headers: {
      "Accept": "application/json",
      "api-token": apiToken,
    },
  });

  if (!testRes.ok) {
    throw new HttpsError(
      "permission-denied",
      `Helcim rejected this API Token (HTTP ${testRes.status}). Please verify the token in Helcim -> All Tools -> Integrations -> API Access.`,
    );
  }

  const db = getFirestore();
  await db.collection("org_integrations_secrets").doc(orgId).set(
    {
      helcimApiToken: apiToken,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: request.auth.uid,
    },
    { merge: true },
  );

  await db
    .collection("organizations")
    .doc(orgId)
    .collection("integrations")
    .doc("helcim")
    .set(
      {
        provider: "helcim",
        status: "CONNECTED",
        tokenMask: `••••${apiToken.slice(-4)}`,
        connectedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: request.auth.uid,
      },
      { merge: true },
    );

  return {
    status: "CONNECTED",
    tokenMask: `••••${apiToken.slice(-4)}`,
  };
});

export const initializeInvoiceCheckout = onCall({ region: REGION, timeoutSeconds: 60 }, async (request) => {
  if (!request.auth?.uid) {
    throw new HttpsError("unauthenticated", "Please sign in to initialize invoice checkout.");
  }

  const invoiceId = typeof request.data?.invoiceId === "string" ? request.data.invoiceId.trim() : "";
  const currency = typeof request.data?.currency === "string" ? request.data.currency.trim() : "CAD";
  const paymentMethod = request.data?.paymentMethod === "ach" ? "ach" : "cc";

  if (!invoiceId) {
    throw new HttpsError("invalid-argument", "A valid invoiceId is required.");
  }

  const { orgId } = await resolveCallerOrg(request.auth.uid);
  const db = getFirestore();

  const [secretSnap, invoiceSnap] = await Promise.all([
    db.collection("org_integrations_secrets").doc(orgId).get(),
    db.collection("invoices").doc(invoiceId).get(),
  ]);

  const apiToken = secretSnap.data()?.helcimApiToken;
  if (typeof apiToken !== "string" || !apiToken.trim()) {
    throw new HttpsError("failed-precondition", "Helcim is not connected for this organization yet.");
  }

  if (!invoiceSnap.exists || invoiceSnap.data()?.orgId !== orgId) {
    throw new HttpsError("not-found", "Client Invoice not found for this organization.");
  }

  const inv = invoiceSnap.data()!;
  const originalAmount = Number(inv.originalAmount) || 0;
  const amountPaid = Number(inv.amountPaid) || 0;
  const balanceDue = Math.round((originalAmount - amountPaid) * 100) / 100;

  if (balanceDue <= 0) {
    throw new HttpsError("failed-precondition", "This Client Invoice is already paid in full.");
  }

  const initRes = await fetch("https://api.helcim.com/v2/helcim-pay/initialize", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json",
      "api-token": apiToken,
    },
    body: JSON.stringify({
      paymentType: "purchase",
      amount: balanceDue,
      currency: currency === "USD" ? "USD" : "CAD",
      paymentMethod,
      invoiceNumber: inv.invoiceNumber || invoiceId,
    }),
  });

  if (!initRes.ok) {
    throw new HttpsError("internal", `Unable to initialize HelcimPay.js session (HTTP ${initRes.status}).`);
  }

  const data = (await initRes.json()) as { checkoutToken?: string; secretToken?: string };
  if (!data.checkoutToken) {
    throw new HttpsError("internal", "Helcim did not return a checkoutToken.");
  }

  await db.collection("paymentCheckoutSessions").doc(data.checkoutToken).set({
    orgId,
    invoiceId,
    invoiceNumber: inv.invoiceNumber || "",
    companyName: inv.companyName || "Client",
    amount: balanceDue,
    currency: currency === "USD" ? "USD" : "CAD",
    createdAt: FieldValue.serverTimestamp(),
  });

  return {
    checkoutToken: data.checkoutToken,
    amount: balanceDue,
    currency: currency === "USD" ? "USD" : "CAD",
  };
});

function verifySignature(rawBody: string, signatureHeader: string | undefined, verifierToken: string): boolean {
  if (!signatureHeader || !verifierToken) return false;
  const parts = signatureHeader.split(" ").map((p) => p.replace(/^v1,/, "").trim()).filter(Boolean);
  const expectedHex = createHmac("sha256", verifierToken).update(rawBody, "utf8").digest("hex");
  const expectedB64 = createHmac("sha256", verifierToken).update(rawBody, "utf8").digest("base64");
  for (const part of parts) {
    const pBuf = Buffer.from(part, "utf8");
    for (const exp of [expectedHex, expectedB64]) {
      const eBuf = Buffer.from(exp, "utf8");
      if (pBuf.length === eBuf.length && timingSafeEqual(pBuf, eBuf)) return true;
    }
  }
  return false;
}

export const paymentPartnerWebhookHandler = onRequest({ region: REGION, timeoutSeconds: 60 }, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method Not Allowed" });
    return;
  }

  const verifierToken = (process.env.HELCIM_WEBHOOK_VERIFIER_TOKEN || "").trim();
  const rawBody = req.rawBody ? req.rawBody.toString("utf8") : JSON.stringify(req.body ?? {});
  const signature = req.header("webhook-signature") || undefined;

  if (verifierToken && !verifySignature(rawBody, signature, verifierToken)) {
    res.status(401).json({ error: "Invalid webhook signature." });
    return;
  }

  const event = (req.body ?? {}) as Record<string, any>;
  const db = getFirestore();

  if (event.connectedAccountId && event.apiToken) {
    const cid = String(event.connectedAccountId);
    const match = /^ogeemo_org_([a-zA-Z0-9_-]+)_\d+$/.exec(cid);
    const orgId = event.orgId || (match ? match[1] : "");
    if (orgId) {
      await db.collection("org_integrations_secrets").doc(orgId).set(
        {
          helcimApiToken: String(event.apiToken),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      await db.collection("organizations").doc(orgId).collection("integrations").doc("helcim").set(
        {
          provider: "helcim",
          connectedAccountId: cid,
          status: "CONNECTED",
          tokenMask: `••••${String(event.apiToken).slice(-4)}`,
          connectedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }
    res.status(200).json({ received: true, type: "connected_account" });
    return;
  }

  const invoiceId = typeof event.invoiceId === "string" ? event.invoiceId : "";
  const orgId = typeof event.orgId === "string" ? event.orgId : "";
  const amount = Number(event.amount) || 0;
  const transactionId = String(event.id || event.transactionId || `TXN-${Date.now()}`);

  if (invoiceId && orgId && amount > 0) {
    const invRef = db.collection("invoices").doc(invoiceId);
    const invSnap = await invRef.get();
    if (invSnap.exists && invSnap.data()?.orgId === orgId) {
      const inv = invSnap.data()!;
      const prevPaid = Number(inv.amountPaid) || 0;
      const original = Number(inv.originalAmount) || 0;
      const newPaid = Math.min(original, Math.round((prevPaid + amount) * 100) / 100);
      const newStatus = newPaid >= original - 0.005 ? "paid" : "partially_paid";
      const today = new Date().toISOString().slice(0, 10);

      const batch = db.batch();
      batch.update(invRef, {
        amountPaid: newPaid,
        status: newStatus,
        lastPaymentTransactionId: transactionId,
      });

      const incomeRef = db.collection("incomeTransactions").doc();
      batch.set(incomeRef, {
        userId: inv.userId || "system",
        orgId,
        date: today,
        company: inv.companyName || "Client",
        description: `Online Payment for Invoice #${inv.invoiceNumber || invoiceId} (Ref: ${transactionId})`,
        totalAmount: amount,
        preTaxAmount: amount,
        taxAmount: 0,
        taxRate: 0,
        incomeCategory: "Part 3A",
        depositedTo: "Bank Account",
        type: "business",
        documentNumber: inv.invoiceNumber || "",
        paymentMethod: "Online Payment (Helcim)",
        masterActionChipAudit: {
          action: "ONLINE_INVOICE_SETTLEMENT",
          transactionId,
          invoiceId,
          settledAt: new Date().toISOString(),
        },
      });

      await batch.commit();
    }
  }

  res.status(200).json({ received: true });
});
