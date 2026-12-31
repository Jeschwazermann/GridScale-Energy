import { Router } from "express";
import { supabaseAdmin as db } from "../lib/supabase.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { anonymousBrief, validateOffer } from "../services/quoteComparison.js";
import { read } from "../services/fulfilment.js";
import { paystack, prices } from "../services/payments.js";

export default function comparisons(verifiedLink) {
  const router = Router();
  const requests = () => db.from("gs_comparisons");
  const consumers = () => db.from("gs_consumers");
  router.use((req, res, next) =>
    process.env.COMPARISONS_ENABLED === "true" ? next() : res.sendStatus(404),
  );
  router.post("/customer", async (req, res) => {
    const link = await verifiedLink(req);
    const { action, id, state, lga, selection, consent } = req.body;
    let consumer = await read(
      consumers().select("id").eq("email", link.email).maybeSingle(),
    );
    if (action === "create") {
      if (
        !link.snapshot ||
        !link.name ||
        consent !== true ||
        ![state, lga].every(
          (v) => typeof v === "string" && /^[a-zA-Z .’'()/&-]{2,80}$/.test(v),
        )
      )
        return res
          .status(400)
          .json({ error: "Confirm your service area and anonymous sharing." });
      if (!consumer)
        consumer = await read(
          consumers()
            .upsert(
              { email: link.email, name: link.name },
              { onConflict: "email" },
            )
            .select("id")
            .single(),
        );
      await read(
        requests().upsert(
          {
            consumer_id: consumer.id,
            request_hash: link.token_hash,
            brief: anonymousBrief(link.snapshot),
            state,
            lga,
          },
          { onConflict: "request_hash", ignoreDuplicates: true },
        ),
      );
    }
    if (!consumer) return res.json({ requests: [], created: false });
    if (["checkout", "cancel", "select"].includes(action)) {
      if (action === "select" && (!selection || consent !== true))
        return res.sendStatus(400);
      const result = await read(
        db.rpc("gs_compare_action", {
          p_consumer: consumer.id,
          p_id: id,
          p_action: action,
          p_selection: action === "select" ? selection : null,
        }),
      );
      if (!result)
        return res.status(409).json({
          error:
            "Unavailable. Refresh to check current quotes or payment status.",
        });
      if (action === "checkout") {
        if (result.url) return res.json(result);
        if (result.amount !== prices.comparison) return res.sendStatus(409);
        const tx = await paystack("transaction/initialize", {
          amount: prices.comparison,
          currency: "NGN",
          email: link.email,
          reference: result.reference,
          callback_url: process.env.CLIENT_URL + "/payment-result",
        });
        // Only hand out a checkout URL once its reference is durable.
        await read(
          requests()
            .update({ authorization_url: tx.authorization_url })
            .eq("reference", result.reference)
            .is("paid_at", null)
            .select("id")
            .single(),
        );
        return res.json({ url: tx.authorization_url });
      }
    }
    const rows = await read(
      db.rpc("gs_compare_list", { p_consumer: consumer.id }),
    );
    const current = await read(
      requests().select("id").eq("request_hash", link.token_hash).maybeSingle(),
    );
    res.json({ requests: rows, created: !!current });
  });
  router.use(requireAuth);
  router.get("/installer", async (req, res) => {
    res.json(await read(db.rpc("gs_bid_list", { p_owner: req.user.id })));
  });
  router.post("/installer/:id", async (req, res) => {
    const offer =
      req.body?.action === "claim" ? null : validateOffer(req.body?.offer);
    const ok = await read(
      db.rpc("gs_bid", {
        p_id: req.params.id,
        p_owner: req.user.id,
        p_offer: offer,
      }),
    );
    if (!ok)
      return res
        .status(409)
        .json({ error: "This slot has closed or is no longer available." });
    res.sendStatus(204);
  });
  return router;
}
