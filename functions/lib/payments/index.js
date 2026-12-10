"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.paymentPartnerWebhookHandler = exports.initializeInvoiceCheckout = exports.verifyHelcimConnection = exports.prefillHelcimApplication = void 0;
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-admin/firestore");
const crypto_1 = require("crypto");
const REGION = "us-central1";
async function resolveCallerOrg(uid) {
    const db = (0, firestore_1.getFirestore)();
    const userSnap = await db.collection("users").doc(uid).get();
    const data = userSnap.data();
    const orgId = typeof (data === null || data === void 0 ? void 0 : data.orgId) === "string" ? data.orgId.trim() : "";
    const accessLevel = typeof (data === null || data === void 0 ? void 0 : data.accessLevel) === "string" ? data.accessLevel : "viewer";
    if (!orgId) {
        throw new https_1.HttpsError("failed-precondition", "Your user profile is not linked to an organization.");
    }
    return { orgId, accessLevel };
}
exports.prefillHelcimApplication = (0, https_1.onCall)({ region: REGION, timeoutSeconds: 60 }, async (request) => {
    var _a, _b, _c;
    if (!((_a = request.auth) === null || _a === void 0 ? void 0 : _a.uid)) {
        throw new https_1.HttpsError("unauthenticated", "Please sign in to start Helcim onboarding.");
    }
    const { orgId } = await resolveCallerOrg(request.auth.uid);
    const db = (0, firestore_1.getFirestore)();
    const connectedAccountId = `ogeemo_org_${orgId.replace(/[^a-zA-Z0-9_-]/g, "")}_${Date.now()}`;
    const payload = (_c = (_b = request.data) === null || _b === void 0 ? void 0 : _b.payload) !== null && _c !== void 0 ? _c : {};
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
                body: JSON.stringify(Object.assign(Object.assign({}, payload), { connectedAccountId })),
            });
            if (response.status === 201 || response.ok) {
                submittedToHelcimApi = true;
                if (partnerPublicToken) {
                    const qs = new URLSearchParams({ pt: partnerPublicToken, cid: connectedAccountId });
                    handoffUrl = `https://hub.helcim.com/signup/register?${qs.toString()}`;
                    isFallback = false;
                }
            }
        }
        catch (err) {
            console.warn("[Helcim Prefill] Partner API call failed, using direct signup fallback.", err);
        }
    }
    await db
        .collection("organizations")
        .doc(orgId)
        .collection("integrations")
        .doc("helcim")
        .set({
        provider: "helcim",
        connectedAccountId,
        status: "PENDING_REGISTRATION",
        submittedToHelcimApi,
        businessOperatingName: payload.businessOperatingName || "",
        emailAddress: payload.emailAddress || "",
        currency: payload.currency || "CAD",
        country: payload.country || "CA",
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        updatedBy: request.auth.uid,
    }, { merge: true });
    return {
        connectedAccountId,
        status: "PENDING_REGISTRATION",
        handoffUrl,
        isFallback,
        submittedToHelcimApi,
    };
});
exports.verifyHelcimConnection = (0, https_1.onCall)({ region: REGION, timeoutSeconds: 60 }, async (request) => {
    var _a, _b;
    if (!((_a = request.auth) === null || _a === void 0 ? void 0 : _a.uid)) {
        throw new https_1.HttpsError("unauthenticated", "Please sign in to connect your Helcim API token.");
    }
    const apiToken = typeof ((_b = request.data) === null || _b === void 0 ? void 0 : _b.apiToken) === "string" ? request.data.apiToken.trim() : "";
    if (!apiToken) {
        throw new https_1.HttpsError("invalid-argument", "Please paste your Helcim Merchant API Token.");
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
        throw new https_1.HttpsError("permission-denied", `Helcim rejected this API Token (HTTP ${testRes.status}). Please verify the token in Helcim -> All Tools -> Integrations -> API Access.`);
    }
    const db = (0, firestore_1.getFirestore)();
    await db.collection("org_integrations_secrets").doc(orgId).set({
        helcimApiToken: apiToken,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        updatedBy: request.auth.uid,
    }, { merge: true });
    await db
        .collection("organizations")
        .doc(orgId)
        .collection("integrations")
        .doc("helcim")
        .set({
        provider: "helcim",
        status: "CONNECTED",
        tokenMask: `••••${apiToken.slice(-4)}`,
        connectedAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        updatedBy: request.auth.uid,
    }, { merge: true });
    return {
        status: "CONNECTED",
        tokenMask: `••••${apiToken.slice(-4)}`,
    };
});
exports.initializeInvoiceCheckout = (0, https_1.onCall)({ region: REGION, timeoutSeconds: 60 }, async (request) => {
    var _a, _b, _c, _d, _e, _f;
    if (!((_a = request.auth) === null || _a === void 0 ? void 0 : _a.uid)) {
        throw new https_1.HttpsError("unauthenticated", "Please sign in to initialize invoice checkout.");
    }
    const invoiceId = typeof ((_b = request.data) === null || _b === void 0 ? void 0 : _b.invoiceId) === "string" ? request.data.invoiceId.trim() : "";
    const currency = typeof ((_c = request.data) === null || _c === void 0 ? void 0 : _c.currency) === "string" ? request.data.currency.trim() : "CAD";
    const paymentMethod = ((_d = request.data) === null || _d === void 0 ? void 0 : _d.paymentMethod) === "ach" ? "ach" : "cc";
    if (!invoiceId) {
        throw new https_1.HttpsError("invalid-argument", "A valid invoiceId is required.");
    }
    const { orgId } = await resolveCallerOrg(request.auth.uid);
    const db = (0, firestore_1.getFirestore)();
    const [secretSnap, invoiceSnap] = await Promise.all([
        db.collection("org_integrations_secrets").doc(orgId).get(),
        db.collection("invoices").doc(invoiceId).get(),
    ]);
    const apiToken = (_e = secretSnap.data()) === null || _e === void 0 ? void 0 : _e.helcimApiToken;
    if (typeof apiToken !== "string" || !apiToken.trim()) {
        throw new https_1.HttpsError("failed-precondition", "Helcim is not connected for this organization yet.");
    }
    if (!invoiceSnap.exists || ((_f = invoiceSnap.data()) === null || _f === void 0 ? void 0 : _f.orgId) !== orgId) {
        throw new https_1.HttpsError("not-found", "Client Invoice not found for this organization.");
    }
    const inv = invoiceSnap.data();
    const originalAmount = Number(inv.originalAmount) || 0;
    const amountPaid = Number(inv.amountPaid) || 0;
    const balanceDue = Math.round((originalAmount - amountPaid) * 100) / 100;
    if (balanceDue <= 0) {
        throw new https_1.HttpsError("failed-precondition", "This Client Invoice is already paid in full.");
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
        throw new https_1.HttpsError("internal", `Unable to initialize HelcimPay.js session (HTTP ${initRes.status}).`);
    }
    const data = (await initRes.json());
    if (!data.checkoutToken) {
        throw new https_1.HttpsError("internal", "Helcim did not return a checkoutToken.");
    }
    await db.collection("paymentCheckoutSessions").doc(data.checkoutToken).set({
        orgId,
        invoiceId,
        invoiceNumber: inv.invoiceNumber || "",
        companyName: inv.companyName || "Client",
        amount: balanceDue,
        currency: currency === "USD" ? "USD" : "CAD",
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return {
        checkoutToken: data.checkoutToken,
        amount: balanceDue,
        currency: currency === "USD" ? "USD" : "CAD",
    };
});
function verifySignature(rawBody, signatureHeader, verifierToken) {
    if (!signatureHeader || !verifierToken)
        return false;
    const parts = signatureHeader.split(" ").map((p) => p.replace(/^v1,/, "").trim()).filter(Boolean);
    const expectedHex = (0, crypto_1.createHmac)("sha256", verifierToken).update(rawBody, "utf8").digest("hex");
    const expectedB64 = (0, crypto_1.createHmac)("sha256", verifierToken).update(rawBody, "utf8").digest("base64");
    for (const part of parts) {
        const pBuf = Buffer.from(part, "utf8");
        for (const exp of [expectedHex, expectedB64]) {
            const eBuf = Buffer.from(exp, "utf8");
            if (pBuf.length === eBuf.length && (0, crypto_1.timingSafeEqual)(pBuf, eBuf))
                return true;
        }
    }
    return false;
}
exports.paymentPartnerWebhookHandler = (0, https_1.onRequest)({ region: REGION, timeoutSeconds: 60 }, async (req, res) => {
    var _a, _b, _c;
    if (req.method !== "POST") {
        res.status(405).json({ error: "Method Not Allowed" });
        return;
    }
    const verifierToken = (process.env.HELCIM_WEBHOOK_VERIFIER_TOKEN || "").trim();
    const rawBody = req.rawBody ? req.rawBody.toString("utf8") : JSON.stringify((_a = req.body) !== null && _a !== void 0 ? _a : {});
    const signature = req.header("webhook-signature") || undefined;
    if (verifierToken && !verifySignature(rawBody, signature, verifierToken)) {
        res.status(401).json({ error: "Invalid webhook signature." });
        return;
    }
    const event = ((_b = req.body) !== null && _b !== void 0 ? _b : {});
    const db = (0, firestore_1.getFirestore)();
    if (event.connectedAccountId && event.apiToken) {
        const cid = String(event.connectedAccountId);
        const match = /^ogeemo_org_([a-zA-Z0-9_-]+)_\d+$/.exec(cid);
        const orgId = event.orgId || (match ? match[1] : "");
        if (orgId) {
            await db.collection("org_integrations_secrets").doc(orgId).set({
                helcimApiToken: String(event.apiToken),
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            }, { merge: true });
            await db.collection("organizations").doc(orgId).collection("integrations").doc("helcim").set({
                provider: "helcim",
                connectedAccountId: cid,
                status: "CONNECTED",
                tokenMask: `••••${String(event.apiToken).slice(-4)}`,
                connectedAt: firestore_1.FieldValue.serverTimestamp(),
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            }, { merge: true });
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
        if (invSnap.exists && ((_c = invSnap.data()) === null || _c === void 0 ? void 0 : _c.orgId) === orgId) {
            const inv = invSnap.data();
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
//# sourceMappingURL=index.js.map