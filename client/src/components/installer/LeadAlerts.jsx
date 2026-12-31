import { useState, useEffect } from "react";
import { alertApi } from "../../services/installerApi";
import { Button, Card } from "./ui";

export default function LeadAlerts() {
  const [prefs, setPrefs] = useState(null);
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    function load() {
      alertApi
        .get()
        .then(({ data }) => {
          if (!active) return;
          setPrefs(data);
          if (data.connected) setLink("");
          setError("");
        })
        .catch(() => {
          if (active) setError("Could not load alert preferences.");
        });
    }
    load();
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
    };
  }, [revision]);
  async function change(body) {
    setBusy(true);
    setError("");
    try {
      if (body) {
        await alertApi.update(body);
        if (body.disconnect) setLink("");
        setRevision((n) => n + 1);
      } else setLink((await alertApi.connect()).data.url);
    } catch {
      setError("Could not update alert preferences. Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="space-y-3">
      <h2 className="ui-title">Local lead alerts</h2>
      <p className="ui-caption">
        Alerts go to approved, paying installers in the customer’s area.
        Customer details stay in the portal.
      </p>
      {error && <p role="alert">{error}</p>}
      {prefs && (
        <fieldset disabled={busy} className="space-y-3">
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={prefs.email}
              onChange={(e) => change({ email: e.target.checked })}
            />
            Email me when new requests arrive
          </label>
          {prefs.connected ? (
            <Button
              variant="secondary"
              onClick={() => change({ disconnect: true })}
            >
              Disconnect Telegram
            </Button>
          ) : (
            prefs.telegram && (
              <Button variant="secondary" onClick={() => change()}>
                {link ? "Replace connection link" : "Connect Telegram"}
              </Button>
            )
          )}
          {link && (
            <p>
              <a
                className="font-semibold text-teal-800 underline"
                href={link}
                rel="noreferrer"
                target="_blank"
              >
                Open Telegram
              </a>{" "}
              and press Start within 10 minutes. Keep this link private.
            </p>
          )}
        </fieldset>
      )}
      {(link || error) && (
        <Button variant="secondary" onClick={() => setRevision((n) => n + 1)}>
          Refresh connection
        </Button>
      )}
    </Card>
  );
}
