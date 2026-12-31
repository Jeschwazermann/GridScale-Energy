import LeadAlerts from "../../components/installer/LeadAlerts";
import { Link, useOutletContext } from "react-router-dom";
import { Plans } from "../Billing";
import { useRef, useState } from "react";
import { Building2, Save, Upload, Zap } from "lucide-react";
import { useAuth } from "../../contexts/useAuth";
import { updateProfile, uploadLogo } from "../../services/installerApi";
import {
  Button,
  Card,
  ErrorState,
  Input,
  PageHeader,
} from "../../components/installer/ui";

const formats = ["image/jpeg", "image/png", "image/webp", "image/svg+xml"];

function LogoEditor({ logo, refreshProfile }) {
  const input = useRef(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function changeLogo(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!formats.includes(file.type))
      return setError("Choose a JPG, PNG, WebP or SVG file.");
    if (file.size > 2 * 1024 * 1024)
      return setError("Choose a logo no larger than 2 MB.");
    setBusy(true);
    setError("");
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = reader.onabort = reject;
        reader.readAsDataURL(file);
      });
      const { data } = await uploadLogo({ base64, mimeType: file.type });
      const url = new URL(data.logoUrl);
      url.searchParams.set("v", Date.now());
      setPreview(url.href);
      await refreshProfile();
    } catch {
      setError(
        "Couldn’t confirm the logo update. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-4">
      <h2 className="ui-title">Company logo</h2>
      <div className="grid h-36 place-items-center rounded-xl border border-dashed border-gray-300 bg-gray-50 p-4">
        {preview || logo ? (
          <img
            className="max-h-24 max-w-full object-contain"
            src={preview || logo}
            alt="Company logo"
          />
        ) : (
          <Building2 className="text-gray-500" size={38} />
        )}
      </div>
      <p className="text-sm text-gray-500">
        Used on quotation PDFs. Uploading a new logo replaces the current one
        immediately.
      </p>
      <input
        ref={input}
        type="file"
        className="hidden"
        aria-label="Company logo file"
        accept={formats.join(",")}
        onChange={changeLogo}
      />
      <Button
        variant="secondary"
        className="w-full"
        disabled={busy}
        onClick={() => input.current.click()}
      >
        <Upload size={16} />
        {busy ? "Uploading…" : "Upload logo"}
      </Button>
      <p className="ui-caption">JPG, PNG, WebP or SVG · Up to 2 MB</p>
      {error ? (
        <ErrorState>{error}</ErrorState>
      ) : (
        preview &&
        !busy && (
          <p role="status" className="text-teal-700">
            Logo updated
          </p>
        )
      )}
    </Card>
  );
}

function ProfileEditor({ user, profile, refreshProfile }) {
  const [form, setForm] = useState(() => ({
    companyName: profile.company_name ?? "",
    contactName: profile.contact_name ?? "",
    address: profile.address ?? "",
    phone: profile.phone ?? "",
    defaultGridTariff: profile.default_grid_tariff ?? "",
    defaultFuelPrice: profile.default_fuel_price ?? "",
  }));
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");

  function field(name) {
    return {
      name,
      value: form[name],
      onChange: (event) => {
        setForm({ ...form, [name]: event.target.value });
        setStatus("");
      },
    };
  }

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setStatus("");
    try {
      await updateProfile({
        companyName: form.companyName.trim() || null,
        contactName: form.contactName.trim() || null,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        defaultGridTariff:
          form.defaultGridTariff === "" ? null : Number(form.defaultGridTariff),
        defaultFuelPrice:
          form.defaultFuelPrice === "" ? null : Number(form.defaultFuelPrice),
      });
      await refreshProfile();
      setStatus("saved");
    } catch {
      setStatus("failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_19rem]">
      <form onSubmit={save} className="min-w-0">
        <fieldset disabled={saving} className="min-w-0 space-y-5">
          <Card className="space-y-5">
            <h2 className="ui-title flex items-center gap-2">
              <Building2 size={19} className="text-teal-700" />
              Business profile
            </h2>
            <div className="grid gap-4 lg:grid-cols-2">
              <Input
                label="Company name"
                autoComplete="organization"
                {...field("companyName")}
              />
              <Input
                label="Contact name"
                autoComplete="name"
                {...field("contactName")}
              />
              <Input
                label="Phone number"
                type="tel"
                autoComplete="tel"
                {...field("phone")}
              />
              <Input
                label="Account email"
                type="email"
                value={user.email ?? ""}
                readOnly
                className="bg-gray-50"
              />
            </div>
            <Input
              label="Business address"
              autoComplete="street-address"
              {...field("address")}
            />
          </Card>
          <Card className="space-y-4">
            <h2 className="ui-title flex items-center gap-2">
              <Zap size={19} className="text-teal-700" />
              Assessment defaults
            </h2>
            <p className="text-gray-500">
              New assessments start with these prices. You can adjust them for
              each customer.
            </p>
            <div className="grid gap-4 lg:grid-cols-2">
              <Input
                label="Grid tariff (₦/kWh)"
                type="number"
                min="0"
                step="any"
                {...field("defaultGridTariff")}
              />
              <Input
                label="Fuel price (₦/litre)"
                type="number"
                min="0"
                step="any"
                {...field("defaultFuelPrice")}
              />
            </div>
          </Card>
          {status === "failed" && (
            <ErrorState>Couldn’t confirm the changes. Please retry.</ErrorState>
          )}
          <div className="flex flex-wrap items-center justify-end gap-4">
            {status === "saved" && (
              <p role="status" className="text-teal-700">
                Settings saved
              </p>
            )}
            <Button type="submit" disabled={saving}>
              <Save size={16} />
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </fieldset>
      </form>
      <LogoEditor logo={profile.logo_url} refreshProfile={refreshProfile} />
    </div>
  );
}

function WorkspaceStatus() {
  const workspace = useOutletContext()?.access;
  if (!workspace || workspace.pending) return <p>Loading workspace…</p>;
  if (workspace.unavailable) return <p>Workspace details unavailable</p>;
  return (
    <>
      <Card className="space-y-2">
        <h2 className="ui-title capitalize">
          {workspace.plan} · {workspace.seats}{" "}
          {workspace.seats === 1 ? "user" : "users"}
        </h2>
        {workspace.expires && (
          <p>
            Access through {new Date(workspace.expires).toLocaleString("en-GB")}
          </p>
        )}
        <p>Verification · {workspace.verification.replaceAll("_", " ")}</p>
        <p>
          {workspace.canClaim
            ? "Eligible for marketplace leads"
            : "Marketplace eligibility requires approval and a paid plan."}
        </p>
        <p className="ui-caption">
          Solo ₦3,000/month · Team ₦10,000/month for three users
        </p>
      </Card>
      {import.meta.env.VITE_BILLING_ENABLED === "true" && (
        <Plans
          checkoutEnabled={workspace.checkoutEnabled}
          test={workspace.testSubscriptions}
          active={["solo", "team"].includes(workspace.plan)}
        />
      )}
    </>
  );
}

export default function SettingsPage() {
  const { user, profile, refreshProfile } = useAuth();
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link
        className="font-semibold text-teal-800 underline"
        to="/installer/verification"
      >
        Installer verification
      </Link>
      <PageHeader
        title="Settings"
        description="Manage your company details, quotation branding and assessment prices."
      />
      {(import.meta.env.VITE_WORKSPACE_STATUS === "true" ||
        import.meta.env.VITE_BILLING_ENABLED === "true") && (
        <WorkspaceStatus key={"workspace-" + user.id} />
      )}
      {import.meta.env.VITE_LEAD_ALERTS === "true" && <LeadAlerts />}
      {profile?.id === user.id ? (
        <ProfileEditor
          key={user.id}
          user={user}
          profile={profile}
          refreshProfile={refreshProfile}
        />
      ) : (
        <ErrorState onRetry={refreshProfile}>
          Your installer profile is unavailable.
        </ErrorState>
      )}
    </div>
  );
}
