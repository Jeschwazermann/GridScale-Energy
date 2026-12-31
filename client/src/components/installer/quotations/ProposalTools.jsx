import { useEffect, useState } from "react";
import { proposalApi } from "../../../services/installerApi";
import { Button, Input } from "../ui";
import { formatNaira } from "../../../utils/formatters";

function Panel({ readOnly, quote, items, dirty, invalid, load }) {
  const [packs, setPacks] = useState([]);
  const [history, setHistory] = useState([]);
  const [name, setName] = useState("");
  const [choices, setChoices] = useState([]);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const current = history[0];

  useEffect(() => {
    let active = true;
    Promise.all([
      proposalApi.packages(),
      quote ? proposalApi.history(quote.id) : null,
    ])
      .then(([p, h]) => {
        if (active) {
          setPacks(p.data);
          setHistory(h?.data ?? []);
        }
      })
      .catch(() => {
        if (active) setMessage("Could not load proposals. Reopen to retry.");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [quote]);

  async function run(action) {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (err) {
      setMessage(
        err.response?.data?.message ||
          "Could not confirm changes. Refresh and check the latest version.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function changePack(remove) {
    const key = remove || name.trim();
    if (remove && !window.confirm("Delete this reusable package?")) return;
    if (
      !remove &&
      packs.some((p) => p.name === key) &&
      !window.confirm("Replace this package?")
    )
      return;
    await run(async () => {
      if (remove) await proposalApi.remove(key);
      else await proposalApi.save(key, items);
      setPacks((await proposalApi.packages()).data);
      setName("");
      setChoices([]);
      setMessage(remove ? "Package deleted." : "Package saved.");
    });
  }
  function share(revoke) {
    run(async () => {
      setLink("");
      const { data } = await proposalApi.share(current.id, {
        alternatives: choices,
        revoke,
      });
      if (!revoke) setLink(location.origin + "/proposal#" + data.token);
      setMessage(
        revoke
          ? "Link revoked."
          : "Link valid until " +
              new Date(data.expires_at).toLocaleString("en-GB"),
      );
      setHistory((await proposalApi.history(quote.id)).data);
    });
  }
  return (
    <fieldset className="mt-4 min-w-0 space-y-4 text-sm" disabled={busy}>
      {message && <p role="status">{message}</p>}
      <fieldset className="min-w-0 space-y-4" disabled={readOnly}>
        <p>
          Save the current line items and selling prices for reuse. Terms and
          customer details stay out of packages.
        </p>
        <Input
          label="Package name"
          value={name}
          maxLength={64}
          onChange={(e) => setName(e.target.value)}
        />
        <Button
          disabled={
            !name.trim() ||
            name.trim() === "Standard" ||
            !items.length ||
            invalid
          }
          onClick={() => changePack()}
        >
          Save as package
        </Button>
        {packs.map((p) => (
          <div key={p.name} className="rounded-xl bg-slate-50 p-3 space-y-2">
            <strong className="break-words">{p.name}</strong>
            <p>
              {p.items.length} items ·{" "}
              {formatNaira(
                p.items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0),
              )}{" "}
              before VAT
            </p>
            <div className="flex gap-4">
              <button
                type="button"
                className="text-teal-800 underline"
                onClick={() => load(p.items)}
              >
                Load package
              </button>
              <button
                type="button"
                className="text-red-800"
                onClick={() => changePack(p.name)}
              >
                Delete
              </button>
            </div>
            {current && !current.decision && (
              <label className="flex gap-2">
                <input
                  type="checkbox"
                  checked={choices.includes(p.name)}
                  disabled={choices.length >= 2 && !choices.includes(p.name)}
                  onChange={(e) =>
                    setChoices(
                      e.target.checked
                        ? [...choices, p.name]
                        : choices.filter((x) => x !== p.name),
                    )
                  }
                />
                Include as alternative
              </label>
            )}
          </div>
        ))}
      </fieldset>
      {current && (
        <>
          <h3 className="font-semibold">
            Customer proposal · v{current.revision}
          </h3>
          {current.decision ? (
            <p>
              Response recorded. Save an edited quotation to issue a new
              version.
            </p>
          ) : (
            <>
              <p>
                Share the saved quotation plus up to two complete packages under
                the same terms. Anyone with the link can respond once. Creating
                another link replaces the previous one.
              </p>
              <Button
                disabled={
                  readOnly ||
                  dirty ||
                  !current.current_version ||
                  current.snapshot.updated_at !== quote.updated_at
                }
                onClick={() => share(false)}
              >
                Create private link
              </Button>
              {current.expires_at && (
                <button
                  className="ml-3 text-red-800"
                  type="button"
                  onClick={() => share(true)}
                >
                  Revoke
                </button>
              )}
              {link && (
                <div className="space-y-2">
                  <input
                    className="ui-input"
                    aria-label="Proposal link"
                    readOnly
                    value={link}
                    onFocus={(e) => e.target.select()}
                  />
                  <button
                    type="button"
                    className="underline"
                    onClick={() =>
                      run(async () => {
                        await navigator.clipboard.writeText(link);
                        setMessage("Link copied.");
                      })
                    }
                  >
                    Copy link
                  </button>
                  <a
                    className="ml-4 text-teal-800 underline"
                    target="_blank"
                    rel="noreferrer"
                    href={
                      "https://wa.me/?text=" +
                      encodeURIComponent("Review your solar proposal: " + link)
                    }
                  >
                    WhatsApp
                  </a>
                </div>
              )}
            </>
          )}
          <h3 className="font-semibold">Revision history</h3>
          {history.map((h) => (
            <details key={h.id}>
              <summary className="cursor-pointer">
                v{h.revision} ·{" "}
                {new Date(h.saved_at).toLocaleDateString("en-GB")} ·{" "}
                {h.decision || (h.expires_at ? "Shared" : "Saved")}
              </summary>
              {h.snapshot.line_items.map((i, k) => (
                <p key={k}>
                  {i.quantity} × {i.description} · {formatNaira(i.unitPrice)}{" "}
                  each
                </p>
              ))}
              <p>
                {h.snapshot.payment_terms} {h.snapshot.notes}
              </p>
              {h.options?.map((option, i) => (
                <details key={i}>
                  <summary>
                    {option.name} · {formatNaira(option.total)}{" "}
                    {i === h.selected_option ? "✓ Accepted" : ""}
                  </summary>
                  {option.items.map((line, j) => (
                    <p key={j}>
                      {line.quantity} × {line.description} ·{" "}
                      {formatNaira(line.unitPrice)}
                    </p>
                  ))}
                </details>
              ))}
              {h.response && (
                <p className="break-words">Customer feedback · {h.response}</p>
              )}
              <button
                type="button"
                className="underline"
                disabled={readOnly}
                onClick={() => load(h.snapshot.line_items, h.snapshot)}
              >
                Restore to draft
              </button>
            </details>
          ))}
        </>
      )}
      {dirty && (
        <p>
          Save the quotation before sharing. Saving changes invalidates older
          links.
        </p>
      )}
    </fieldset>
  );
}

export default function ProposalTools(props) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl bg-white border border-slate-200 p-4">
      <button
        type="button"
        className="font-semibold text-teal-800"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Packages, sharing &amp; history
      </button>
      {open && (
        <Panel
          key={props.quote?.updated_at ?? props.quote?.id ?? "draft"}
          {...props}
        />
      )}
    </div>
  );
}
