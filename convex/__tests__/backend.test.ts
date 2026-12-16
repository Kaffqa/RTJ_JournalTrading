// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { registerCore, sessionIdentity } from "@convex-dev/auth/test";
import { registerPassword } from "@convex-dev/auth/components/password/test";
import { registerGoogleOauth } from "@convex-dev/auth/components/google/test";
import schema from "../schema";
import { api, components, internal } from "../_generated/api";
import { decryptSecret, encryptSecret, sha256Hex } from "../lib/crypto";

// Matches convex-test DEFAULT_CONVEX_CLOUD_URL so @convex-dev/auth validates token issuer in tests
const testProc = (
  globalThis as unknown as {
    process?: { env?: Record<string, string | undefined> };
  }
).process;
if (testProc?.env && !testProc.env.CONVEX_CLOUD_URL) {
  testProc.env.CONVEX_CLOUD_URL = "https://some-deployment.convex.cloud";
}

const modules = import.meta.glob("../**/!(*.*.*)*.*s");

function createTestBackend() {
  const t = convexTest(schema, modules);
  registerCore(t, "auth");
  registerPassword(t, "authPassword");
  registerGoogleOauth(t, "authGoogle");
  return t;
}

describe("RTJ Convex Backend: Auth, Isolation, Invariants & Migration", () => {
  it("signs up user via Email/Password and auto-provisions My Account on 14-day Pro Reverse Trial", async () => {
    const t = createTestBackend();
    const res = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Alice Trader",
      username: "alice_fx",
      email: "Alice@Example.com",
      password: "StrongPassword#2026",
    });

    expect(res.status).toBe("complete");
    if (res.status !== "complete") throw new Error("Expected complete sign-up");

    const asAlice = t.withIdentity(sessionIdentity(res.tokens));
    const viewer = await asAlice.query(api.users.getViewerBundle, {});
    expect(viewer).not.toBeNull();
    expect(viewer!.user.email).toBe("alice@example.com");
    expect(viewer!.user.role).toBe("USER");
    expect(viewer!.settings.plan).toBe("pro");
    expect(viewer!.settings.isTrialActive).toBe(true);
    expect(viewer!.settings.trialEndsAt).toBeGreaterThan(Date.now() + 13 * 86_400_000);

    const workspace = await asAlice.query(api.trades.getWorkspaceData, {});
    expect(workspace).not.toBeNull();
    expect(workspace!.accounts).toHaveLength(1);
    expect(workspace!.accounts[0].name).toBe("My Account");
    expect(workspace!.accounts[0].account.bal).toBe(10000);
    expect(workspace!.accounts[0].account.t).toHaveLength(0);
  });

  it("handles password verification errors and Google-only accounts gracefully", async () => {
    const t = createTestBackend();
    await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Bob Trader",
      username: "bob_fx",
      email: "bob@example.com",
      password: "MySecurePassword!99",
    });

    const wrong = await t.mutation(api.auth.signInWithEmailPassword, {
      email: "bob@example.com",
      password: "WrongPassword#123",
    });
    expect(wrong.status).toBe("error");
    if (wrong.status === "error") {
      expect(wrong.userError.error).toBe("INVALID_CREDENTIALS");
    }

    const ok = await t.mutation(api.auth.signInWithEmailPassword, {
      email: "bob@example.com",
      password: "MySecurePassword!99",
    });
    expect(ok.status).toBe("complete");

    // Create Google-only user directly and confirm email/password sign-in rejects with GOOGLE_ONLY_ACCOUNT
    await t.mutation(internal.userLifecycle.createUserGoogle, {
      method: {
        name: "google",
        profile: {
          id: "g_sub_only",
          email: "googleonly@gmail.com",
          emailVerified: true,
          name: "Google User",
        },
      },
    });
    const googleAttempt = await t.mutation(api.auth.signInWithEmailPassword, {
      email: "googleonly@gmail.com",
      password: "AnyPassword#123",
    });
    expect(googleAttempt.status).toBe("error");
    if (googleAttempt.status === "error") {
      expect(googleAttempt.userError.error).toBe("GOOGLE_ONLY_ACCOUNT");
    }
  });

  it("auto-links verified Google login to existing Email/Password user of the same email", async () => {
    const t = createTestBackend();
    const signup = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Clara FX",
      username: "clara_fx",
      email: "clara@gmail.com",
      password: "ClaraPassword#888",
    });
    if (signup.status !== "complete") throw new Error("Expected signup complete");

    const asClara = t.withIdentity(sessionIdentity(signup.tokens));
    await asClara.mutation(api.trades.upsertTrade, {
      accountName: "My Account",
      editClientId: null,
      trade: {
        sym: "XAUUSD",
        dir: "Buy",
        date: "2026-12-01",
        entry: 2650,
        exit: 2675,
        sl: 2640,
        tp: 2680,
        pnl: 750,
        rr: 2.5,
        lot: 0.3,
        sess: "London",
        emo: "Disciplined",
        conf: ["FVG"],
        strat: "Sweep",
        note: "Clean setup",
      },
    });

    const linkedUserId = await t.mutation(internal.userLifecycle.createUserGoogle, {
      method: {
        name: "google",
        profile: {
          id: "google_sub_clara",
          email: "clara@gmail.com",
          emailVerified: true,
          name: "Clara Google",
        },
      },
    });

    expect(String(linkedUserId)).toBe(signup.tokens.userId);
    const workspace = await asClara.query(api.trades.getWorkspaceData, {});
    expect(workspace!.accounts[0].account.t).toHaveLength(1);
    expect(workspace!.accounts[0].account.t[0].pnl).toBe(750);
  });

  it("enforces strict tenant isolation, single-account protection, and bid deduplication", async () => {
    const t = createTestBackend();

    // Unauthenticated mutation blocked
    await expect(
      t.mutation(api.files.generateUploadUrl, {})
    ).rejects.toThrow();

    const s1 = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "User One",
      username: "user_one",
      email: "one@example.com",
      password: "PasswordOne#2026",
    });
    const s2 = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "User Two",
      username: "user_two",
      email: "two@example.com",
      password: "PasswordTwo#2026",
    });
    if (s1.status !== "complete" || s2.status !== "complete") {
      throw new Error("Expected both signups");
    }

    const asOne = t.withIdentity(sessionIdentity(s1.tokens));
    const asTwo = t.withIdentity(sessionIdentity(s2.tokens));

    // Cannot delete last account
    await expect(
      asOne.mutation(api.accounts.deleteAccount, { name: "My Account" })
    ).rejects.toThrow();

    // Grant User One Plus plan so multi-account + CSV appendTrades are allowed
    await t.run(async (ctx) => {
      const sub = await ctx.db
        .query("subscriptions")
        .filter((q) => q.eq(q.field("userId"), s1.tokens.userId))
        .first();
      if (sub) {
        await ctx.db.patch(sub._id, {
          planId: "plus",
          status: "active",
          currentPeriodEnd: Date.now() + 30 * 86400_000,
        });
      }
    });

    // User One creates Prop 50K + imports trades with duplicate bid
    await asOne.mutation(api.accounts.saveAccount, {
      oldName: null,
      newName: "Prop 50K",
      bal: 50000,
      dd: 2500,
      type: "Funded Account",
      ddType: "trailing",
      target: 4000,
    });

    const sampleTrade = {
      sym: "EURUSD",
      dir: "Sell" as const,
      date: "2026-12-05",
      entry: 1.09,
      exit: 1.085,
      sl: 1.092,
      tp: 1.084,
      pnl: 500,
      rr: 2.5,
      lot: 1.0,
      sess: "New York",
      emo: "Disciplined",
      conf: ["OB"],
      strat: "NY Open",
      note: "",
    };

    const batch = await asOne.mutation(api.trades.appendTrades, {
      accountName: "Prop 50K",
      trades: [
        { ...sampleTrade, bid: "mt5_1001" },
        { ...sampleTrade, bid: "mt5_1001", pnl: 999 },
        { ...sampleTrade, bid: "mt5_1002", sym: "GBPUSD", pnl: -150 },
      ],
    });
    expect(batch).toEqual({ imported: 2, skipped: 1 });

    // User Two cannot see User One's Prop 50K or write/delete to it
    const wsTwo = await asTwo.query(api.trades.getWorkspaceData, {});
    expect(wsTwo!.accounts.map((a) => a.name)).toEqual(["My Account"]);
    await expect(
      asTwo.mutation(api.trades.upsertTrade, {
        accountName: "Prop 50K",
        editClientId: null,
        trade: sampleTrade,
      })
    ).rejects.toThrow();
    await expect(
      asTwo.mutation(api.accounts.deleteAccount, { name: "Prop 50K" })
    ).rejects.toThrow();
  });

  it("migrates legacy local bundle while stripping Demo Prop 50K remnants", async () => {
    const t = createTestBackend();
    const signup = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Dina Migrator",
      username: "dina_fx",
      email: "dina@example.com",
      password: "DinaPassword#2026",
    });
    if (signup.status !== "complete") throw new Error("Expected signup complete");
    const asDina = t.withIdentity(sessionIdentity(signup.tokens));

    const migrated = await asDina.mutation(api.migration.migrateLocalBundle, {
      accounts: [
        {
          name: "Demo Prop 50K",
          bal: 50000,
          dd: 2500,
          type: "Funded Account",
          ddType: "trailing",
          target: 4000,
          trades: [
            {
              clientId: 900101,
              sym: "XAUUSD",
              dir: "Buy",
              date: "2026-12-01",
              entry: 2600,
              exit: 2620,
              sl: 2590,
              tp: 2620,
              pnl: 500,
              rr: 2,
              lot: 0.25,
              sess: "London",
              emo: "Disciplined",
              conf: [],
              strat: "Demo",
              note: "Should be skipped",
            },
          ],
        },
        {
          name: "IC Markets Live",
          bal: 15000,
          dd: 1500,
          type: "Personal Account",
          ddType: "static",
          target: 0,
          trades: [
            {
              clientId: 101,
              bid: "ic_55",
              src: "manual",
              sym: "XAUUSD",
              dir: "Buy",
              date: "2026-12-08",
              entry: 2655,
              exit: 2675,
              sl: 2645,
              tp: 2675,
              pnl: 400,
              rr: 2,
              lot: 0.2,
              sess: "London",
              emo: "Disciplined",
              conf: ["Sweep"],
              strat: "Sweep",
              note: "Real migrated trade",
            },
          ],
        },
      ],
      notes: [
        {
          clientId: 910001,
          title: "Demo Note",
          body: "Skip me",
          tags: ["DEMO"],
          pin: 0,
          ts: 1000,
          up: 1000,
          cm: [],
        },
        {
          clientId: 501,
          title: "London Rulebook",
          body: "Wait for sweep",
          tags: ["PLAYBOOK"],
          pin: 1,
          ts: 2000,
          up: 2000,
          cm: [],
        },
      ],
      psy: [
        {
          clientId: 701,
          date: "2026-12-08",
          emo: "Disciplined",
          score: 5,
          revenge: false,
          note: "Patient",
        },
      ],
      rules: [{ strategyName: "Sweep", rules: "Confirm M15 BOS" }],
      news: [],
    });

    expect(migrated).toEqual({
      accountsImported: 1,
      tradesImported: 1,
      notesImported: 1,
    });

    const ws = await asDina.query(api.trades.getWorkspaceData, {});
    expect(ws!.accounts.map((a) => a.name)).toEqual(["My Account", "IC Markets Live"]);
    expect(ws!.notes).toHaveLength(1);
    expect(ws!.notes[0].title).toBe("London Rulebook");
    expect(ws!.rules.Sweep).toBe("Confirm M15 BOS");
  });

  it("enforces userFiles ownership on deleteStorageFile and supports changePassword flows", async () => {
    const t = createTestBackend();

    const s1 = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Owner Trader",
      username: "owner_fx",
      email: "owner@example.com",
      password: "OwnerPassword#2026",
    });
    const s2 = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Other Trader",
      username: "other_fx",
      email: "other@example.com",
      password: "OtherPassword#2026",
    });
    if (s1.status !== "complete" || s2.status !== "complete") {
      throw new Error("Expected both signups");
    }

    const asOwner = t.withIdentity(sessionIdentity(s1.tokens));
    const asOther = t.withIdentity(sessionIdentity(s2.tokens));

    const storageId = await t.run(async (ctx) => {
      return await ctx.storage.store(new Blob(["mock-image-bytes"], { type: "image/png" }));
    });

    const finalized = await asOwner.mutation(api.files.finalizeUpload, { storageId });
    expect(finalized.storageId).toBe(storageId);

    // Other user cannot overwrite ownership or delete Owner's storage blob
    await expect(
      asOther.mutation(api.files.finalizeUpload, { storageId })
    ).rejects.toThrow();
    await expect(
      asOther.mutation(api.files.deleteStorageFile, { storageId })
    ).rejects.toThrow();

    // Owner can delete their own uploaded file and userFiles row is cleaned up
    await asOwner.mutation(api.files.deleteStorageFile, { storageId });
    const remainingFileRecord = await t.run(async (ctx) =>
      ctx.db
        .query("userFiles")
        .withIndex("by_storage", (q) => q.eq("storageId", storageId))
        .first()
    );
    expect(remainingFileRecord).toBeNull();

    // Email/password user must supply valid currentPassword before changing password
    const badChange = await asOwner.mutation(api.auth.changePassword, {
      currentPassword: "WrongPassword#2026",
      newPassword: "NewOwnerPassword#2026",
    });
    expect(badChange).toEqual({
      success: false,
      userError: { error: "INVALID_CREDENTIALS" },
    });

    const goodChange = await asOwner.mutation(api.auth.changePassword, {
      currentPassword: "OwnerPassword#2026",
      newPassword: "NewOwnerPassword#2026",
      signOutOtherSessions: true,
    });
    expect(goodChange).toEqual({ success: true });

    const loginNew = await t.mutation(api.auth.signInWithEmailPassword, {
      email: "owner@example.com",
      password: "NewOwnerPassword#2026",
    });
    expect(loginNew.status).toBe("complete");

    // Google-only user (hasPassword === false) can set an initial password
    const googleUserId = await t.mutation(internal.userLifecycle.createUserGoogle, {
      method: {
        name: "google",
        profile: {
          id: "google_sub_no_pw",
          email: "googleonly@gmail.com",
          emailVerified: true,
          name: "Google Only",
        },
      },
    });
    const googleTokens = await t.mutation(
      components.auth.public._internal_dangerous_signIn,
      {
        claims: {
          method: "google",
          profile: {
            id: "google_sub_no_pw",
            email: "googleonly@gmail.com",
            emailVerified: true,
            name: "Google Only",
          },
        },
        componentPath: "auth",
        userId: String(googleUserId),
        accessTokenTtlSeconds: 3600,
        refreshInactivityTimeoutSeconds: 86400,
        sessionMaxLifetimeSeconds: 604800,
      }
    );
    const asGoogleUser = t.withIdentity(sessionIdentity(googleTokens));

    const setInitialPw = await asGoogleUser.mutation(api.auth.changePassword, {
      currentPassword: "",
      newPassword: "GoogleInitPassword#2026",
    });
    expect(setInitialPw).toEqual({ success: true });

    const googleWs = await asGoogleUser.query(api.users.getViewerBundle, {});
    expect(googleWs?.user.hasPassword).toBe(true);
  });

  it("enforces Pure Freemium Soft Lock limits and processes idempotent Midtrans Core API webhooks", async () => {
    const t = createTestBackend();
    const signup = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Budi Free",
      username: "budi_free",
      email: "budi@example.com",
      password: "BudiPassword#2026",
    });
    if (signup.status !== "complete") throw new Error("Expected signup complete");
    const asBudi = t.withIdentity(sessionIdentity(signup.tokens));

    // Expire initial 14-day trial so we test post-trial Free Soft Lock limits
    await t.run(async (ctx) => {
      const sub = await ctx.db
        .query("subscriptions")
        .filter((q) => q.eq(q.field("status"), "trial"))
        .first();
      if (sub) {
        await ctx.db.patch(sub._id, { status: "active", planId: "free", trialEndsAt: 0 });
      }
    });

    // Free user: 1 account max (My Account exists -> 2nd blocked)
    await expect(
      asBudi.mutation(api.accounts.saveAccount, {
        oldName: null,
        newName: "Second Account",
        bal: 5000,
        dd: 500,
        type: "Personal Account",
        ddType: "static",
        target: 0,
      })
    ).rejects.toThrow();

    // Free user: Pro Mode fields, Voice Entry, Psychology, CSV append, Notes tags/images blocked
    const baseTrade = {
      sym: "XAUUSD",
      dir: "Buy" as const,
      date: "2026-12-10",
      entry: 2650,
      exit: 2660,
      sl: 2645,
      tp: 2665,
      pnl: 100,
      rr: 2,
      lot: 0.1,
      sess: "London",
      emo: "Disciplined",
      conf: [],
      strat: "Strat1",
      note: "Basic trade",
    };

    await expect(
      asBudi.mutation(api.trades.upsertTrade, {
        accountName: "My Account",
        editClientId: null,
        trade: { ...baseTrade, src: "voice" },
      })
    ).rejects.toThrow();

    await expect(
      asBudi.mutation(api.trades.upsertTrade, {
        accountName: "My Account",
        editClientId: null,
        trade: { ...baseTrade, f: { gr: "A+" } },
      })
    ).rejects.toThrow();

    await expect(
      asBudi.mutation(api.journalExtras.addPsychologyLog, {
        date: "2026-12-10",
        emo: "Calm",
        score: 5,
        revenge: false,
        note: "Blocked on Free",
      })
    ).rejects.toThrow();

    await expect(
      asBudi.mutation(api.trades.appendTrades, {
        accountName: "My Account",
        trades: [baseTrade],
      })
    ).rejects.toThrow();

    // Free user can create text-only note, but not note with tags or images
    const textNoteId = await asBudi.mutation(api.journalExtras.saveNote, {
      title: "Daily Text Note",
      body: "Follow plan",
      tags: [],
      pin: 0,
    });
    expect(textNoteId).toBeGreaterThan(0);

    await expect(
      asBudi.mutation(api.journalExtras.saveNote, {
        title: "Tagged Note",
        body: "Should fail",
        tags: ["TP"],
        pin: 0,
      })
    ).rejects.toThrow();

    // Free user can use up to 5 distinct strategies; 6th strategy blocked in upsertTrade & setStrategyRule
    for (let i = 1; i <= 5; i++) {
      await asBudi.mutation(api.trades.upsertTrade, {
        accountName: "My Account",
        editClientId: null,
        trade: { ...baseTrade, strat: `Strat${i}` },
      });
    }
    await expect(
      asBudi.mutation(api.trades.upsertTrade, {
        accountName: "My Account",
        editClientId: null,
        trade: { ...baseTrade, strat: "Strat6" },
      })
    ).rejects.toThrow();
    await expect(
      asBudi.mutation(api.journalExtras.setStrategyRule, {
        strategyName: "Strat6",
        rules: "Should fail",
      })
    ).rejects.toThrow();
    // Reusing an existing strategy remains allowed
    await asBudi.mutation(api.trades.upsertTrade, {
      accountName: "My Account",
      editClientId: null,
      trade: { ...baseTrade, strat: "Strat1" },
    });

    // Default auto-seeded promo is FOUNDER699 only (RTJHEMAT20 is NOT auto-seeded)
    const missingDefault = await asBudi.query(api.billing.previewPromo, {
      rawCode: "RTJHEMAT20",
      planId: "plus",
      bill: "month",
    });
    expect(missingDefault.valid).toBe(false);

    const founderPreview = await asBudi.query(api.billing.previewPromo, {
      rawCode: "FOUNDER699",
      planId: "pro",
      bill: "life",
    });
    expect(founderPreview.valid).toBe(true);
    expect(founderPreview.finalAmount).toBe(699000);

    // Manually seed an admin promo for testing percentage discount + webhook
    await t.run(async (ctx) => {
      await ctx.db.insert("promoCodes", {
        code: "RTJHEMAT20",
        discountType: "percentage",
        discountValue: 20,
        applicablePlans: ["plus", "pro"],
        applicableCycles: ["month", "year", "life"],
        startDate: 0,
        maxUses: 100,
        currentUses: 0,
        maxUsesPerUser: 3,
        minTransactionAmount: 0,
        isActive: true,
        createdAt: Date.now(),
      });
    });

    const promo20 = await asBudi.query(api.billing.previewPromo, {
      rawCode: "RTJHEMAT20",
      planId: "plus",
      bill: "month",
    });
    expect(promo20.valid).toBe(true);
    expect(promo20.finalAmount).toBe(19999);

    // Seed default FOUNDER699 + simulate pending Plus Monthly payment + idempotent Midtrans webhook
    await t.mutation(internal.billing.ensureDefaultPromoCodes, {});
    const prepPlus = await asBudi.mutation(internal.billing.preparePaymentContext, {
      planId: "plus",
      bill: "month",
      method: "qris",
      promoCode: "RTJHEMAT20",
    });
    if (prepPlus.reused) throw new Error("Expected fresh payment context");

    await t.mutation(internal.billing.recordPendingPayment, {
      userId: prepPlus.userId,
      invoiceNumber: prepPlus.invoiceNumber,
      planId: prepPlus.planId,
      bill: prepPlus.effectiveBill,
      amount: prepPlus.finalAmount,
      originalAmount: prepPlus.originalAmount,
      discountAmount: prepPlus.discountAmount,
      promoCode: prepPlus.promoCode,
      method: "qris",
      channel: "qris",
      qrString: "000201010212MOCKQRIS",
      expiresAt: Date.now() + 900_000,
    });

    // Duplicate webhook notification must be idempotent
    const firstHook = await t.mutation(internal.billing.applyMidtransNotification, {
      orderId: prepPlus.invoiceNumber,
      transactionStatus: "settlement",
      fraudStatus: "accept",
      rawGrossAmount: `${prepPlus.finalAmount}.00`,
      transactionId: "tx_mock_1",
      paymentType: "qris",
    });
    expect(firstHook.status).toBe("paid");

    const dupHook = await t.mutation(internal.billing.applyMidtransNotification, {
      orderId: prepPlus.invoiceNumber,
      transactionStatus: "settlement",
      fraudStatus: "accept",
      rawGrossAmount: `${prepPlus.finalAmount}.00`,
      transactionId: "tx_mock_1",
      paymentType: "qris",
    });
    expect(dupHook.status).toBe("already_paid");

    const overviewAfterPlus = await asBudi.query(api.billing.getBillingOverview, {});
    expect(overviewAfterPlus?.currentPlan).toBe("plus");
    expect(overviewAfterPlus?.invoices).toHaveLength(1);

    // Plus allows up to 3 accounts (2nd & 3rd succeed, 4th blocked)
    await asBudi.mutation(api.accounts.saveAccount, {
      oldName: null,
      newName: "Plus Acc 2",
      bal: 10000,
      dd: 1000,
      type: "Personal Account",
      ddType: "static",
      target: 0,
    });
    await asBudi.mutation(api.accounts.saveAccount, {
      oldName: null,
      newName: "Plus Acc 3",
      bal: 10000,
      dd: 1000,
      type: "Personal Account",
      ddType: "static",
      target: 0,
    });
    await expect(
      asBudi.mutation(api.accounts.saveAccount, {
        oldName: null,
        newName: "Plus Acc 4",
        bal: 10000,
        dd: 1000,
        type: "Personal Account",
        ddType: "static",
        target: 0,
      })
    ).rejects.toThrow();

    // Upgrade to Pro Lifetime using FOUNDER699 -> unlocks unlimited accounts & blocks double-buy
    const prepPro = await asBudi.mutation(internal.billing.preparePaymentContext, {
      planId: "pro",
      bill: "life",
      method: "va_bca",
      promoCode: "FOUNDER699",
    });
    if (prepPro.reused) throw new Error("Expected fresh pro payment");
    expect(prepPro.finalAmount).toBe(699000);

    await t.mutation(internal.billing.recordPendingPayment, {
      userId: prepPro.userId,
      invoiceNumber: prepPro.invoiceNumber,
      planId: prepPro.planId,
      bill: prepPro.effectiveBill,
      amount: prepPro.finalAmount,
      originalAmount: prepPro.originalAmount,
      discountAmount: prepPro.discountAmount,
      promoCode: prepPro.promoCode,
      method: "va_bca",
      channel: "bank_transfer",
      vaNumber: "1234567890",
      bankCode: "bca",
      expiresAt: Date.now() + 86400_000,
    });

    await t.mutation(internal.billing.applyMidtransNotification, {
      orderId: prepPro.invoiceNumber,
      transactionStatus: "settlement",
      fraudStatus: "accept",
      rawGrossAmount: "699000.00",
      transactionId: "tx_mock_2",
      paymentType: "bank_transfer",
    });

    const overviewAfterPro = await asBudi.query(api.billing.getBillingOverview, {});
    expect(overviewAfterPro?.currentPlan).toBe("pro");
    expect(overviewAfterPro?.isLifetimeActive).toBe(true);
    expect(overviewAfterPro?.founderSlotsLeft).toBe(99);
    expect(overviewAfterPro?.invoices).toHaveLength(2);

    // Double-buy blocked for Pro Lifetime
    await expect(
      asBudi.mutation(internal.billing.preparePaymentContext, {
        planId: "pro",
        bill: "month",
        method: "qris",
      })
    ).rejects.toThrow();

    // 4th account now succeeds on Pro
    await asBudi.mutation(api.accounts.saveAccount, {
      oldName: null,
      newName: "Pro Acc 4",
      bal: 25000,
      dd: 2000,
      type: "Funded Account",
      ddType: "trailing",
      target: 3000,
    });
  });

  it("grants SUPER_ADMIN automatic Pro Lifetime, blocks regular users from /admin APIs, and manages grants, promos, suspend, announcements & audit logs", async () => {
    const t = createTestBackend();

    const adminSignup = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "RTJ Admin",
      username: "rtj_admin",
      email: "admin.rtj@example.com",
      password: "AdminPassword#2026",
    });
    const userSignup = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Trader Biasa",
      username: "trader_biasa",
      email: "trader.biasa@example.com",
      password: "TraderPassword#2026",
    });
    if (adminSignup.status !== "complete" || userSignup.status !== "complete") {
      throw new Error("Expected both signups");
    }

    const asAdmin = t.withIdentity(sessionIdentity(adminSignup.tokens));
    const asUser = t.withIdentity(sessionIdentity(userSignup.tokens));

    // Promote adminSignup directly in DB
    const adminUserId = await t.run(async (ctx) => {
      const u = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", "admin.rtj@example.com"))
        .first();
      if (!u) throw new Error("Admin missing");
      await ctx.db.patch(u._id, { role: "SUPER_ADMIN" });
      return u._id;
    });
    const regularUserId = await t.run(async (ctx) => {
      const u = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", "trader.biasa@example.com"))
        .first();
      if (!u) throw new Error("User missing");
      return u._id;
    });
    expect(adminUserId).toBeTruthy();

    // SUPER_ADMIN automatically gets Pro Lifetime access without paying
    const adminViewer = await asAdmin.query(api.users.getViewerBundle, {});
    expect(adminViewer?.user.role).toBe("SUPER_ADMIN");
    expect(adminViewer?.settings.plan).toBe("pro");
    expect(adminViewer?.settings.bill).toBe("life");
    expect(adminViewer?.settings.isLifetimeActive).toBe(true);

    // Regular user is strictly forbidden from calling admin APIs
    await expect(asUser.query(api.admin.getOverviewMetrics, {})).rejects.toThrow();
    await expect(asUser.query(api.admin.listUsers, {})).rejects.toThrow();
    await expect(asUser.query(api.support.adminListThreads, {})).rejects.toThrow();

    // Expire regular user's initial 14-day trial before testing Admin Grant -> Revoke -> Free
    await t.run(async (ctx) => {
      const sub = await ctx.db
        .query("subscriptions")
        .withIndex("by_user", (q) => q.eq("userId", regularUserId))
        .first();
      if (sub) {
        await ctx.db.patch(sub._id, { status: "active", planId: "free", trialEndsAt: 0 });
      }
    });

    // Admin grants Pro 30d to regular user -> user immediately becomes Pro
    const grantId = await asAdmin.mutation(api.admin.grantFreeAccess, {
      targetUserId: regularUserId,
      planId: "pro",
      durationType: "30d",
      reason: "Partner KOL testing",
    });
    let userViewer = await asUser.query(api.users.getViewerBundle, {});
    expect(userViewer?.settings.plan).toBe("pro");

    // Admin revokes grant -> user returns to Free immediately
    await asAdmin.mutation(api.admin.revokeFreeGrant, { grantId });
    userViewer = await asUser.query(api.users.getViewerBundle, {});
    expect(userViewer?.settings.plan).toBe("free");

    // Admin creates promo code & global announcement + maintenance mode
    await asAdmin.mutation(api.admin.upsertPromoCode, {
      code: "TESTADMIN50",
      discountType: "percentage",
      discountValue: 50,
      applicablePlans: ["plus", "pro"],
      applicableCycles: ["month", "year", "life"],
      maxUses: 50,
      maxUsesPerUser: 1,
      minTransactionAmount: 0,
      isActive: true,
    });

    await asAdmin.mutation(api.admin.upsertAnnouncement, {
      title: "Info Rilis",
      message: "Fitur Live Support Chat kini aktif.",
      variant: "info",
      targetPlans: ["all"],
      ctaAction: "support",
      ctaLabel: "Buka Chat",
      isActive: true,
    });

    await asAdmin.mutation(api.admin.updateSystemSettings, {
      maintenanceMode: true,
      maintenanceMessage: "Maintenance 5 menit.",
      supportOnline: true,
      supportHoursText: "09:00 - 21:00 WIB",
    });

    userViewer = await asUser.query(api.users.getViewerBundle, {});
    expect(userViewer?.system.maintenanceMode).toBe(true);
    expect(userViewer?.system.announcement?.title).toBe("Info Rilis");

    // Suspend blocks user workspace mutations (preferences, trades, notes),
    // while still allowing suspended user to appeal via Support Chat
    await asAdmin.mutation(api.admin.setUserSuspended, {
      targetUserId: regularUserId,
      suspended: true,
      reason: "Test suspend",
    });
    await expect(
      asUser.mutation(api.users.updatePreferences, { cur: "IDR" })
    ).rejects.toThrow();
    await expect(
      asUser.mutation(api.trades.upsertTrade, {
        accountName: "My Account",
        trade: {
          sym: "XAUUSD",
          dir: "Buy",
          date: "2026-12-10",
          entry: 2650,
          exit: 2660,
          sl: 2640,
          tp: 2660,
          pnl: 100,
          rr: 1,
          lot: 0.1,
          sess: "London",
          emo: "Disciplined",
          conf: [],
          strat: "BOS",
          note: "Should be blocked while suspended",
        },
      })
    ).rejects.toThrow();
    await expect(
      asUser.mutation(api.journalExtras.saveNote, {
        title: "Blocked Note",
        body: "Should fail while suspended",
        tags: [],
        pin: 0,
      })
    ).rejects.toThrow();
    // Appeal via Support Chat still succeeds
    const appeal = await asUser.mutation(api.support.sendUserMessage, {
      body: "Mohon tinjau penangguhan akun saya.",
      category: "account",
    });
    expect(appeal.threadId).toBeTruthy();

    await asAdmin.mutation(api.admin.setUserSuspended, {
      targetUserId: regularUserId,
      suspended: false,
    });
    await asUser.mutation(api.users.updatePreferences, { cur: "IDR" });

    // Audit log recorded all sensitive admin actions
    const logs = await asAdmin.query(api.admin.listAuditLogs, {});
    expect(logs.length).toBeGreaterThanOrEqual(6);
  });

  it("runs real-time Support Chat end-to-end with anti-IDOR isolation and Admin manual payment override", async () => {
    const t = createTestBackend();

    const adminSignup = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Admin Support",
      username: "admin_sup",
      email: "admin.sup@example.com",
      password: "AdminSupPassword#2026",
    });
    const u1Signup = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "User Satu",
      username: "user_satu",
      email: "satu@example.com",
      password: "UserSatuPassword#2026",
    });
    const u2Signup = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "User Dua",
      username: "user_dua",
      email: "dua@example.com",
      password: "UserDuaPassword#2026",
    });
    if (
      adminSignup.status !== "complete" ||
      u1Signup.status !== "complete" ||
      u2Signup.status !== "complete"
    ) {
      throw new Error("Expected all signups");
    }

    await t.run(async (ctx) => {
      const u = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", "admin.sup@example.com"))
        .first();
      if (u) await ctx.db.patch(u._id, { role: "SUPER_ADMIN" });
    });

    const asAdmin = t.withIdentity(sessionIdentity(adminSignup.tokens));
    const asU1 = t.withIdentity(sessionIdentity(u1Signup.tokens));
    const asU2 = t.withIdentity(sessionIdentity(u2Signup.tokens));

    // User 1 opens support chat and sends complaint
    const sent = await asU1.mutation(api.support.sendUserMessage, {
      body: "Halo admin, pembayaran VA saya belum berubah status.",
      category: "billing",
      contextPath: "/app/settings",
    });
    expect(sent.threadId).toBeTruthy();

    // User 2 cannot read User 1's support thread (anti-IDOR)
    await expect(
      asU2.query(api.support.getMySupportConversation, { threadId: sent.threadId })
    ).rejects.toThrow();

    // Admin sees 1 unread message and replies
    const unreadBefore = await asAdmin.query(api.support.adminGetUnreadSupportCount, {});
    expect(unreadBefore.unreadMessages).toBe(1);

    await asAdmin.mutation(api.support.adminReplyThread, {
      threadId: sent.threadId,
      body: "Siap, sedang kami cek invoice Anda sekarang.",
    });

    const u1Summary = await asU1.query(api.support.getMySupportSummary, {});
    expect(u1Summary?.unreadByUser).toBe(1);
    expect(u1Summary?.latestStatus).toBe("waiting_user");

    // Admin marks resolved & User 1 marks read
    await asU1.mutation(api.support.markUserThreadRead, { threadId: sent.threadId });
    await asAdmin.mutation(api.support.adminUpdateThreadStatus, {
      threadId: sent.threadId,
      status: "resolved",
    });

    const u1Conv = await asU1.query(api.support.getMySupportConversation, {});
    expect(u1Conv?.currentThread?.status).toBe("resolved");
    // 3 messages: initial user message + automatic greeting + admin reply
    expect(u1Conv?.messages).toHaveLength(3);
    expect(u1Conv?.messages[1].senderRole).toBe("ADMIN");
    expect(u1Conv?.messages[1].body).toContain("Admin akan segera membalas");

    // Emergency manual paid override for User 1's pending payment
    const prep = await asU1.mutation(internal.billing.preparePaymentContext, {
      planId: "plus",
      bill: "month",
      method: "va_bca",
    });
    if (prep.reused) {
      throw new Error("Expected fresh payment prep");
    }
    await t.mutation(internal.billing.recordPendingPayment, {
      userId: prep.userId,
      invoiceNumber: prep.invoiceNumber,
      planId: prep.planId,
      bill: prep.effectiveBill,
      amount: prep.finalAmount,
      originalAmount: prep.originalAmount,
      discountAmount: prep.discountAmount,
      method: "va_bca",
      channel: "bank_transfer",
      vaNumber: "888811112222",
      bankCode: "bca",
      expiresAt: Date.now() + 86400_000,
    });

    const overrideRes = await asAdmin.mutation(api.admin.adminMarkPaymentPaid, {
      invoiceNumber: prep.invoiceNumber,
      reason: "Bukti mutasi BCA terverifikasi manual",
    });
    expect(overrideRes.status).toBe("paid");

    const u1ViewerAfter = await asU1.query(api.users.getViewerBundle, {});
    expect(u1ViewerAfter?.settings.plan).toBe("plus");
  });

  it("enforces fail-closed AES-256-GCM broker encryption and tests MT5 webhook sync, deduplication & Soft Pause", async () => {
    const env = testProc?.env;
    const prevEncKey = env?.BROKER_ENCRYPTION_KEY;
    if (env) delete env.BROKER_ENCRYPTION_KEY;
    await expect(encryptSecret("secret-payload")).rejects.toThrow();

    if (env) {
      env.BROKER_ENCRYPTION_KEY = "rtj-test-encryption-key-32-chars-minimum-value";
    }
    try {
      const c1 = await encryptSecret("api-key-123");
      const c2 = await encryptSecret("api-key-123");
      expect(c1).not.toBe(c2);
      expect(await decryptSecret(c1)).toBe("api-key-123");
      expect(await decryptSecret(c2)).toBe("api-key-123");
    } finally {
      if (env) {
        if (prevEncKey === undefined) delete env.BROKER_ENCRYPTION_KEY;
        else env.BROKER_ENCRYPTION_KEY = prevEncKey;
      }
    }

    const t = createTestBackend();
    const s = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Pro Sync Trader",
      username: "pro_sync",
      email: "pro.sync@example.com",
      password: "ProSyncPassword#2026",
    });
    if (s.status !== "complete") throw new Error("Expected signup");
    const asUser = t.withIdentity(sessionIdentity(s.tokens));

    // Expire initial 14-day trial so user is on Free tier before testing Soft Pause
    await t.run(async (ctx) => {
      const u = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", "pro.sync@example.com"))
        .first();
      if (u) {
        const sub = await ctx.db
          .query("subscriptions")
          .withIndex("by_user", (q) => q.eq("userId", u._id))
          .first();
        if (sub) {
          await ctx.db.patch(sub._id, { status: "active", planId: "free", trialEndsAt: 0 });
        }
      }
    });

    // Free user cannot create webhook connection
    await expect(
      asUser.mutation(api.brokerSync.createWebhookConnection, {
        accountName: "My Account",
        platform: "MT5",
      })
    ).rejects.toThrow();

    // Grant Pro to user
    const grantId = await t.run(async (ctx) => {
      const u = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", "pro.sync@example.com"))
        .first();
      if (!u) throw new Error("Missing user");
      return await ctx.db.insert("freeAccessGrants", {
        userId: u._id,
        planId: "pro",
        durationType: "30d",
        startDate: Date.now(),
        expirationDate: Date.now() + 86400_000,
        reason: "Pro test",
        status: "active",
        createdAt: Date.now(),
      });
    });

    const created = await asUser.mutation(api.brokerSync.createWebhookConnection, {
      accountName: "My Account",
      platform: "MT5",
      server: "ICMarkets-Live",
    });
    expect(created.rawToken.startsWith("rtj_sync_")).toBe(true);
    const tokenHash = await sha256Hex(created.rawToken);

    // Ping succeeds
    const pingRes = await t.mutation(internal.brokerSync.ingestWebhookTradesInternal, {
      tokenHash,
      ping: true,
      trades: [],
    });
    expect(pingRes.status).toBe("pong");

    // Ingest 1 trade + verify duplicate skip
    const sampleTrade = {
      brokerId: "mt5-99001",
      sym: "XAUUSD",
      dir: "Buy" as const,
      date: "2026-12-10",
      entry: 2650,
      exit: 2665,
      sl: 2640,
      tp: 2665,
      pnl: 150,
      rr: 1.5,
      lot: 0.1,
      sess: "London",
      note: "Auto-sync MT5 EA",
    };
    const firstPush = await t.mutation(internal.brokerSync.ingestWebhookTradesInternal, {
      tokenHash,
      trades: [sampleTrade],
    });
    expect(firstPush.imported).toBe(1);
    expect(firstPush.skipped).toBe(0);

    const dupPush = await t.mutation(internal.brokerSync.ingestWebhookTradesInternal, {
      tokenHash,
      trades: [sampleTrade],
    });
    expect(dupPush.imported).toBe(0);
    expect(dupPush.skipped).toBe(1);

    // Revoke Pro -> Soft Pause keeps connection intact without importing new trade
    await t.run(async (ctx) => {
      await ctx.db.patch(grantId, { status: "revoked" });
    });
    const pausedPush = await t.mutation(internal.brokerSync.ingestWebhookTradesInternal, {
      tokenHash,
      trades: [{ ...sampleTrade, brokerId: "mt5-99002" }],
    });
    expect(pausedPush.status).toBe("paused_plan_required");
    expect(pausedPush.imported).toBe(0);

    const connOverview = await asUser.query(api.brokerSync.listMyBrokerConnections, {});
    expect(connOverview?.connections).toHaveLength(1);
    expect(connOverview?.connections[0].status).toBe("paused_plan_required");
    expect(connOverview?.logs.length).toBeGreaterThanOrEqual(4);
  });

  it("supports mandatory Email Verification OTP, typo email change, and 6-digit OTP password reset", async () => {
    const t = createTestBackend();
    const s = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Manual Signup",
      username: "manual_otp",
      email: "typo.user@example.com",
      password: "InitialPassword#2026",
    });
    if (s.status !== "complete") throw new Error("Expected signup");
    const asUser = t.withIdentity(sessionIdentity(s.tokens));

    // Manual signup requires email verification
    let viewer = await asUser.query(api.users.getViewerBundle, {});
    expect(viewer?.user.emailVerified).toBe(false);
    expect(viewer?.user.requireEmailVerification).toBe(true);

    // User fixes typo email before verifying
    const updated = await asUser.mutation(api.emailOtp.updatePendingVerificationEmail, {
      newEmail: "fixed.user@example.com",
    });
    expect(updated.email).toBe("fixed.user@example.com");

    // Seed OTP record directly (simulating Gmail send)
    const verifyHash = await sha256Hex("rtj-otp:verify_email:fixed.user@example.com:123456");
    await t.mutation(internal.emailOtp.createOtpRecordInternal, {
      email: "fixed.user@example.com",
      purpose: "verify_email",
      codeHash: verifyHash,
    });

    // Wrong OTP fails
    await expect(asUser.mutation(api.emailOtp.verifyEmailOtp, { code: "999999" })).rejects.toThrow();

    // Correct OTP verifies email
    const verRes = await asUser.mutation(api.emailOtp.verifyEmailOtp, { code: "123456" });
    expect(verRes.verified).toBe(true);

    viewer = await asUser.query(api.users.getViewerBundle, {});
    expect(viewer?.user.emailVerified).toBe(true);
    expect(viewer?.user.requireEmailVerification).toBe(false);

    // Password reset via 6-digit OTP
    const resetHash = await sha256Hex("rtj-otp:reset_password:fixed.user@example.com:654321");
    await t.mutation(internal.emailOtp.createOtpRecordInternal, {
      email: "fixed.user@example.com",
      purpose: "reset_password",
      codeHash: resetHash,
    });

    const resetRes = await t.mutation(api.emailOtp.completePasswordResetWithOtp, {
      email: "fixed.user@example.com",
      code: "654321",
      newPassword: "BrandNewPassword#2026",
    });
    expect(resetRes.success).toBe(true);

    // Old password rejected, new password works
    const oldLogin = await t.mutation(api.auth.signInWithEmailPassword, {
      email: "fixed.user@example.com",
      password: "InitialPassword#2026",
    });
    expect(oldLogin.status).toBe("error");

    const newLogin = await t.mutation(api.auth.signInWithEmailPassword, {
      email: "fixed.user@example.com",
      password: "BrandNewPassword#2026",
    });
    expect(newLogin.status).toBe("complete");
  });

  it("allows self-service permanent account deletion while preserving payments accounting records", async () => {
    const t = createTestBackend();

    const s = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Delete Me",
      username: "deleteme_user",
      email: "deleteme@example.com",
      password: "DeleteAccount#2026",
    });
    if (s.status !== "complete") throw new Error("Expected signup");
    const asUser = t.withIdentity(sessionIdentity(s.tokens));

    // Add a trade & a note
    await asUser.mutation(api.trades.upsertTrade, {
      accountName: "My Account",
      editClientId: null,
      trade: {
        sym: "EURUSD",
        dir: "Buy",
        date: "2026-12-12",
        entry: 1.08,
        exit: 1.09,
        sl: 1.075,
        tp: 1.095,
        pnl: 100,
        rr: 2,
        lot: 0.1,
        sess: "London",
        emo: "Disciplined",
        strat: "Breakout",
        conf: [],
        note: "Before delete",
        imageUrls: [],
        src: "manual",
      },
    });
    await asUser.mutation(api.journalExtras.saveNote, {
      title: "Temp Note",
      body: "Will be deleted",
      tags: [],
      pin: 0,
    });

    // Seed a payment record for accounting preservation check
    const viewer = await asUser.query(api.users.getViewerBundle, {});
    const userId = viewer!.user.id;
    await t.mutation(internal.billing.recordPendingPayment, {
      userId,
      invoiceNumber: "RTJ-20261212-DEL01",
      planId: "plus",
      bill: "month",
      amount: 24999,
      originalAmount: 24999,
      discountAmount: 0,
      method: "qris",
      channel: "qris",
      expiresAt: Date.now() + 900_000,
    });

    // Wrong confirmation text rejected
    await expect(
      asUser.mutation(api.users.deleteMyAccountPermanently, { confirmText: "wrong" })
    ).rejects.toThrow();

    // Valid confirmation deletes user & personal data, preserves payment row
    const delRes = await asUser.mutation(api.users.deleteMyAccountPermanently, {
      confirmText: "HAPUS",
    });
    expect(delRes.deleted).toBe(true);

    const afterState = await t.run(async (ctx) => {
      const u = await ctx.db.get(userId);
      const accs = await ctx.db
        .query("tradingAccounts")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect();
      const notes = await ctx.db
        .query("notes")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect();
      const pays = await ctx.db
        .query("payments")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect();
      return { u, accCount: accs.length, noteCount: notes.length, payCount: pays.length };
    });

    expect(afterState.u).toBeNull();
    expect(afterState.accCount).toBe(0);
    expect(afterState.noteCount).toBe(0);
    expect(afterState.payCount).toBe(1);
  });

  it("expires stale pending payments without touching active pending or paid payments", async () => {
    const t = createTestBackend();
    const signUp = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Housekeep User",
      username: "housekeep_fx",
      email: "housekeep@example.com",
      password: "StrongPassword#2026",
    });
    if (signUp.status !== "complete") throw new Error("Expected complete sign-up");
    const asUser = t.withIdentity(sessionIdentity(signUp.tokens));
    await asUser.mutation(api.users.ensureWorkspaceInitialized, {});
    const viewer = await asUser.query(api.users.getViewerBundle, {});
    const userId = viewer!.user.id;
    const now = Date.now();

    await t.mutation(internal.billing.recordPendingPayment, {
      userId,
      invoiceNumber: "RTJ-STALE-01",
      planId: "plus",
      bill: "month",
      amount: 24999,
      originalAmount: 24999,
      discountAmount: 0,
      method: "qris",
      channel: "qris",
      expiresAt: now - 60_000,
    });
    await t.mutation(internal.billing.recordPendingPayment, {
      userId,
      invoiceNumber: "RTJ-FRESH-02",
      planId: "plus",
      bill: "month",
      amount: 24999,
      originalAmount: 24999,
      discountAmount: 0,
      method: "qris",
      channel: "qris",
      expiresAt: now + 600_000,
    });

    const res = await t.mutation(internal.billing.expireStalePendingPayments, {});
    expect(res.expiredCount).toBe(1);

    const statuses = await t.run(async (ctx) => {
      const stale = await ctx.db
        .query("payments")
        .withIndex("by_invoice", (q) => q.eq("invoiceNumber", "RTJ-STALE-01"))
        .first();
      const fresh = await ctx.db
        .query("payments")
        .withIndex("by_invoice", (q) => q.eq("invoiceNumber", "RTJ-FRESH-02"))
        .first();
      return { stale: stale?.status, fresh: fresh?.status };
    });

    expect(statuses.stale).toBe("expired");
    expect(statuses.fresh).toBe("pending");
  });

  it("cleans up stale OTP rows while keeping fresh OTP rows", async () => {
    const t = createTestBackend();
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    await t.run(async (ctx) => {
      await ctx.db.insert("emailOtps", {
        email: "old@example.com",
        purpose: "verify_email",
        codeHash: "hash-old",
        attempts: 0,
        expiresAt: now - 2 * dayMs,
        createdAt: now - 2 * dayMs,
      });
      await ctx.db.insert("emailOtps", {
        email: "fresh@example.com",
        purpose: "verify_email",
        codeHash: "hash-fresh",
        attempts: 0,
        expiresAt: now + 10 * 60_000,
        createdAt: now,
      });
    });

    const res = await t.mutation(internal.billing.cleanupExpiredOtps, {});
    expect(res.deletedCount).toBe(1);

    const remaining = await t.run(async (ctx) => ctx.db.query("emailOtps").collect());
    expect(remaining).toHaveLength(1);
    expect(remaining[0].email).toBe("fresh@example.com");
  });

  it("marks lapsed subscriptions expired and sends H-3 reminders idempotently", async () => {
    const t = createTestBackend();
    const lapsedSignUp = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Lapsed User",
      username: "lapsed_fx",
      email: "lapsed@example.com",
      password: "StrongPassword#2026",
    });
    if (lapsedSignUp.status !== "complete") throw new Error("Expected complete sign-up");
    const asLapsed = t.withIdentity(sessionIdentity(lapsedSignUp.tokens));
    await asLapsed.mutation(api.users.ensureWorkspaceInitialized, {});
    const lapsedViewer = await asLapsed.query(api.users.getViewerBundle, {});

    const soonSignUp = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Soon User",
      username: "soon_fx",
      email: "soon@example.com",
      password: "StrongPassword#2026",
    });
    if (soonSignUp.status !== "complete") throw new Error("Expected complete sign-up");
    const asSoon = t.withIdentity(sessionIdentity(soonSignUp.tokens));
    await asSoon.mutation(api.users.ensureWorkspaceInitialized, {});
    const soonViewer = await asSoon.query(api.users.getViewerBundle, {});

    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const soonPeriodEnd = now + 2 * dayMs;

    await t.run(async (ctx) => {
      const lapsedSub = await ctx.db
        .query("subscriptions")
        .withIndex("by_user", (q) => q.eq("userId", lapsedViewer!.user.id))
        .first();
      await ctx.db.patch(lapsedSub!._id, {
        planId: "plus",
        bill: "month",
        status: "active",
        currentPeriodEnd: now - 1000,
      });

      const soonSub = await ctx.db
        .query("subscriptions")
        .withIndex("by_user", (q) => q.eq("userId", soonViewer!.user.id))
        .first();
      await ctx.db.patch(soonSub!._id, {
        planId: "pro",
        bill: "month",
        status: "active",
        currentPeriodEnd: soonPeriodEnd,
      });
    });

    const firstRun = await t.mutation(internal.billing.processSubscriptionLifecycle, {});
    expect(firstRun.expiredCount).toBe(1);
    expect(firstRun.remindersSent).toBe(1);

    // Second run must be idempotent (0 expired, 0 duplicate reminders)
    const secondRun = await t.mutation(internal.billing.processSubscriptionLifecycle, {});
    expect(secondRun.expiredCount).toBe(0);
    expect(secondRun.remindersSent).toBe(0);

    const verified = await t.run(async (ctx) => {
      const lapsedSub = await ctx.db
        .query("subscriptions")
        .withIndex("by_user", (q) => q.eq("userId", lapsedViewer!.user.id))
        .first();
      const soonSub = await ctx.db
        .query("subscriptions")
        .withIndex("by_user", (q) => q.eq("userId", soonViewer!.user.id))
        .first();
      return {
        lapsedStatus: lapsedSub?.status,
        soonStatus: soonSub?.status,
        reminderSentFor: soonSub?.expiryReminderSentFor,
      };
    });

    expect(verified.lapsedStatus).toBe("expired");
    expect(verified.soonStatus).toBe("active");
    expect(verified.reminderSentFor).toBe(soonPeriodEnd);
  });

  it("proportionally converts remaining Plus days on Pro upgrade and blocks active Pro -> Plus downgrade", async () => {
    const t = createTestBackend();
    const signUp = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Prorate User",
      username: "prorate_fx",
      email: "prorate@example.com",
      password: "StrongPassword#2026",
    });
    if (signUp.status !== "complete") throw new Error("Expected complete sign-up");
    const asUser = t.withIdentity(sessionIdentity(signUp.tokens));
    await asUser.mutation(api.users.ensureWorkspaceInitialized, {});
    const viewer = await asUser.query(api.users.getViewerBundle, {});
    const userId = viewer!.user.id;
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    // Give user 20 remaining days of active Plus
    await t.run(async (ctx) => {
      const sub = await ctx.db
        .query("subscriptions")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();
      await ctx.db.patch(sub!._id, {
        planId: "plus",
        bill: "month",
        status: "active",
        currentPeriodEnd: now + 20 * dayMs,
      });
    });

    // Upgrade to Pro Monthly (30 days + ~10 bonus days from 20 Plus days)
    const prepPro = await asUser.mutation(internal.billing.preparePaymentContext, {
      planId: "pro",
      bill: "month",
      method: "qris",
    });
    if (prepPro.reused) throw new Error("Expected fresh payment context");
    await t.mutation(internal.billing.recordPendingPayment, {
      userId,
      invoiceNumber: prepPro.invoiceNumber,
      planId: "pro",
      bill: "month",
      amount: prepPro.finalAmount,
      originalAmount: prepPro.originalAmount,
      discountAmount: 0,
      method: "qris",
      channel: "qris",
      expiresAt: now + 900_000,
    });
    await t.mutation(internal.billing.applyMidtransNotification, {
      orderId: prepPro.invoiceNumber,
      transactionStatus: "settlement",
      rawGrossAmount: `${prepPro.finalAmount}.00`,
    });

    const subAfterUpgrade = await t.run(async (ctx) =>
      ctx.db
        .query("subscriptions")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first()
    );
    expect(subAfterUpgrade?.planId).toBe("pro");
    // 30 days + ~10 days bonus => clearly > 38 days from now
    expect((subAfterUpgrade?.currentPeriodEnd || 0) - now).toBeGreaterThan(38 * dayMs);

    // Attempting to downgrade to Plus while Pro is active must be rejected
    await expect(
      asUser.mutation(internal.billing.preparePaymentContext, {
        planId: "plus",
        bill: "month",
        method: "qris",
      })
    ).rejects.toThrow();
  });

  it("tracks user tradeCount counter and enforces support message rate limit", async () => {
    const t = createTestBackend();
    const signUp = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Counter User",
      username: "counter_fx",
      email: "counter@example.com",
      password: "StrongPassword#2026",
    });
    if (signUp.status !== "complete") throw new Error("Expected complete sign-up");
    const asUser = t.withIdentity(sessionIdentity(signUp.tokens));
    await asUser.mutation(api.users.ensureWorkspaceInitialized, {});
    const viewer = await asUser.query(api.users.getViewerBundle, {});
    const userId = viewer!.user.id;

    const cid = await asUser.mutation(api.trades.upsertTrade, {
      accountName: "My Account",
      editClientId: null,
      trade: {
        sym: "XAUUSD",
        dir: "Buy",
        date: "2026-12-12",
        entry: 2650,
        exit: 2660,
        sl: 2645,
        tp: 2665,
        pnl: 100,
        rr: 2,
        lot: 0.1,
        sess: "London",
        emo: "Disciplined",
        strat: "Breakout",
        conf: [],
        note: "Counter test",
        imageUrls: [],
        src: "manual",
      },
    });
    const afterInsert = await t.run(async (ctx) => ctx.db.get(userId));
    expect(afterInsert?.tradeCount).toBe(1);

    await asUser.mutation(api.trades.deleteTrade, {
      accountName: "My Account",
      clientId: cid,
    });
    const afterDelete = await t.run(async (ctx) => ctx.db.get(userId));
    expect(afterDelete?.tradeCount).toBe(0);

    // Send 10 support messages within 60s -> allowed; 11th -> rate limited
    for (let i = 0; i < 10; i++) {
      await asUser.mutation(api.support.sendUserMessage, {
        body: `Test message ${i + 1}`,
        category: "general",
      });
    }
    await expect(
      asUser.mutation(api.support.sendUserMessage, {
        body: "11th message should be blocked",
        category: "general",
      })
    ).rejects.toThrow();
  });

  it("rejects non-image uploads, sanitizes note HTML server-side, and rate limits checkout creation", async () => {
    const t = createTestBackend();
    const signUp = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Security Test User",
      username: "sec_hardening",
      email: "sec_hardening@example.com",
      password: "StrongPassword#2026",
    });
    if (signUp.status !== "complete") throw new Error("Expected complete sign-up");
    const asUser = t.withIdentity(sessionIdentity(signUp.tokens));
    await asUser.mutation(api.users.ensureWorkspaceInitialized, {});

    // 1. Non-image MIME (text/html & image/svg+xml) rejected and never registered in userFiles
    const htmlBlobId = await t.run(async (ctx) =>
      ctx.storage.store(new Blob(["<script>alert(1)</script>"], { type: "text/html" }))
    );
    await expect(
      asUser.mutation(api.files.finalizeUpload, { storageId: htmlBlobId })
    ).rejects.toThrow(/gambar|INVALID_FILE_TYPE/i);
    const htmlFileRec = await t.run(async (ctx) =>
      ctx.db
        .query("userFiles")
        .withIndex("by_storage", (q) => q.eq("storageId", htmlBlobId))
        .first()
    );
    expect(htmlFileRec).toBeNull();

    const svgBlobId = await t.run(async (ctx) =>
      ctx.storage.store(new Blob(["<svg onload='alert(1)'/>"], { type: "image/svg+xml" }))
    );
    await expect(
      asUser.mutation(api.files.finalizeUpload, { storageId: svgBlobId })
    ).rejects.toThrow(/gambar|INVALID_FILE_TYPE/i);

    // 2. Server-side HTML sanitization in saveNote
    const noteCid = await asUser.mutation(api.journalExtras.saveNote, {
      title: "Sanitize Test",
      body: "Safe body",
      bodyHtml:
        '<p><b>Setup Valid</b></p><script>alert(1)</script><img src="x" onerror="alert(2)"/><a href="javascript:alert(3)">bad</a>',
      tags: [],
      pin: 0,
    });
    const storedNote = await t.run(async (ctx) =>
      ctx.db
        .query("notes")
        .filter((q) => q.eq(q.field("clientId"), noteCid))
        .first()
    );
    expect(storedNote?.bodyHtml).toContain("<p><b>Setup Valid</b></p>");
    expect(storedNote?.bodyHtml).not.toContain("<script");
    expect(storedNote?.bodyHtml).not.toContain("onerror=");
    expect(storedNote?.bodyHtml).not.toContain("javascript:");

    // 3. Checkout rate limit: 5 new invoice contexts allowed in 10 minutes, 6th rejected
    for (let i = 0; i < 5; i++) {
      const prep = await asUser.mutation(internal.billing.preparePaymentContext, {
        planId: "plus",
        bill: "month",
        method: "qris",
      });
      expect(prep.reused).toBe(false);
    }
    await expect(
      asUser.mutation(internal.billing.preparePaymentContext, {
        planId: "plus",
        bill: "month",
        method: "qris",
      })
    ).rejects.toThrow(/Terlalu banyak|RATE_LIMITED/i);
  });

  it("supports 14-day Pro Reverse Trial lifecycle, early Plus/Pro upgrade, and H-3 reminder cron", async () => {
    const t = createTestBackend();
    const s1 = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Trial User One",
      username: "trial_one",
      email: "trial.one@example.com",
      password: "TrialPassword#2026",
    });
    if (s1.status !== "complete") throw new Error("Expected signup");
    const asOne = t.withIdentity(sessionIdentity(s1.tokens));
    const v1 = await asOne.query(api.users.getViewerBundle, {});
    expect(v1?.settings.plan).toBe("pro");
    expect(v1?.settings.isTrialActive).toBe(true);
    const initialTrialEnd = v1!.settings.trialEndsAt;

    // During trial, user can create >1 account (Pro feature)
    await asOne.mutation(api.accounts.saveAccount, {
      oldName: null,
      newName: "Prop Funded 100K",
      bal: 100000,
      dd: 10000,
      type: "Funded Account",
      ddType: "trailing",
      target: 8000,
    });

    // During trial, user is ALLOWED to checkout Plus (exempt from active-Pro downgrade block)
    const plusPrep = await asOne.mutation(internal.billing.preparePaymentContext, {
      planId: "plus",
      bill: "month",
      method: "qris",
    });
    expect(plusPrep.reused).toBe(false);

    // Early upgrade to Pro during trial preserves remaining trial days
    const proPrep = await asOne.mutation(internal.billing.preparePaymentContext, {
      planId: "pro",
      bill: "month",
      method: "qris",
    });
    if (proPrep.reused) throw new Error("Expected fresh invoice");
    await t.mutation(internal.billing.recordPendingPayment, {
      userId: v1!.user.id,
      invoiceNumber: proPrep.invoiceNumber,
      planId: "pro",
      bill: "month",
      amount: proPrep.finalAmount,
      originalAmount: proPrep.originalAmount,
      discountAmount: proPrep.discountAmount,
      method: "qris",
      channel: "qris",
      expiresAt: Date.now() + 900_000,
    });
    await t.mutation(internal.billing.applyMidtransNotification, {
      orderId: proPrep.invoiceNumber,
      transactionStatus: "settlement",
      rawGrossAmount: `${proPrep.finalAmount}.00`,
    });

    const afterPro = await asOne.query(api.users.getViewerBundle, {});
    expect(afterPro?.settings.plan).toBe("pro");
    expect(afterPro?.settings.isTrialActive).toBe(false);
    // Remaining ~14d trial + 30d paid = ~44d
    expect(afterPro?.settings.currentPeriodEnd).toBeGreaterThanOrEqual(
      initialTrialEnd + 29 * 86_400_000
    );

    // Second user: test H-3 reminder & expiry transition via lifecycle cron
    const s2 = await t.mutation(api.auth.signUpWithEmailPassword, {
      name: "Trial User Two",
      username: "trial_two",
      email: "trial.two@example.com",
      password: "TrialPassword#2026",
    });
    if (s2.status !== "complete") throw new Error("Expected signup");
    const asTwo = t.withIdentity(sessionIdentity(s2.tokens));
    const v2 = await asTwo.query(api.users.getViewerBundle, {});
    const now = Date.now();
    const twoDaysLeft = now + 2 * 86_400_000;

    await t.run(async (ctx) => {
      const sub = await ctx.db
        .query("subscriptions")
        .withIndex("by_user", (q) => q.eq("userId", v2!.user.id))
        .first();
      if (sub) {
        await ctx.db.patch(sub._id, { trialEndsAt: twoDaysLeft });
      }
    });

    // Cron sends H-3 reminder once (idempotent)
    const r1 = await t.mutation(internal.billing.processSubscriptionLifecycle, {});
    expect(r1.remindersSent).toBeGreaterThanOrEqual(1);
    const r2 = await t.mutation(internal.billing.processSubscriptionLifecycle, {});
    expect(r2.remindersSent).toBe(0);

    // Expire trial -> cron transitions to Free cleanly
    await t.run(async (ctx) => {
      const sub = await ctx.db
        .query("subscriptions")
        .withIndex("by_user", (q) => q.eq("userId", v2!.user.id))
        .first();
      if (sub) {
        await ctx.db.patch(sub._id, { trialEndsAt: now - 5_000 });
      }
    });
    const r3 = await t.mutation(internal.billing.processSubscriptionLifecycle, {});
    expect(r3.expiredCount).toBeGreaterThanOrEqual(1);

    const v2After = await asTwo.query(api.users.getViewerBundle, {});
    expect(v2After?.settings.plan).toBe("free");
    expect(v2After?.settings.isTrialActive).toBe(false);
  });
});
