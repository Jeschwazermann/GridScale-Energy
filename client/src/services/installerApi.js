import axios from "axios";
import { supabase } from "../lib/supabase";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

/* ── Interceptor: attach Supabase JWT to every request ──
   This means callers never need to think about auth headers. */
api.interceptors.request.use(async (config) => {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (session?.access_token) {
    config.headers.Authorization = `Bearer ${session.access_token}`;
  }
  return config;
});

/* ── Assessments ── */
export const runAssessment = (payload) =>
  api.post("/api/installer/assessments", payload);
export const fetchAssessment = (id) =>
  api.get(`/api/installer/assessments/${id}`);

/* ── Sizing ── */
// export const fetchSizing = (effectiveDailyKWh) =>
//   api.post("/api/installer/sizing", { effectiveDailyKWh });
/* ── Sizing ── */
export const fetchSizing = (effectiveDailyKWh, location = {}) =>
  api.post("/api/installer/sizing", {
    effectiveDailyKWh,
    address: location.address,
    lga: location.lga,
    state: location.state,
  });

/* ── Quotations ── */
export const createQuotation = (payload) =>
  api.post("/api/installer/quotations", payload);
export const fetchQuotation = (id) =>
  api.get(`/api/installer/quotations/${id}`);
export const updateQuotation = (id, payload) =>
  api.put(`/api/installer/quotations/${id}`, payload);

/* ── Profile ── */
export const updateProfile = (payload) =>
  api.put("/api/installer/profile", payload);
export const uploadLogo = (payload) =>
  api.post("/api/installer/profile/logo", payload);

/* ── Leads (claim/convert actions go through Express) ── */
export const claimLead = (id) => api.put(`/api/installer/leads/${id}/claim`);
export const convertLead = (id) =>
  api.put(`/api/installer/leads/${id}/convert`);

/* ── Cashflow ── */
export const computeCashflow = (assessmentId, payload = {}) =>
  api.post(`/api/cashflow/assessment/${assessmentId}`, payload);

export const fetchCashflowProjection = (assessmentId) =>
  api.get(`/api/cashflow/assessment/${assessmentId}`);

export const computeScenarios = (assessmentId, payload = {}) =>
  api.post(`/api/cashflow/scenarios/${assessmentId}`, payload);

/* ── Consumption Profiles ── */
export const fetchProfile = (profileId) =>
  api.get(`/api/profiles/${profileId}`);

export const fetchProfileTemplates = (type) =>
  api.get(`/api/profiles/templates/${type}`);

export const createProfile = (payload) => api.post("/api/profiles", payload);

export const updateProfileHeader = (profileId, payload) =>
  api.patch(`/api/profiles/${profileId}`, payload);

export const updateProfileAppliances = (profileId, payload) =>
  api.put(`/api/profiles/${profileId}/appliances`, payload);

export const fetchQuotationPdf = (id) =>
  api.get(`/api/quotations/${id}/pdf`, { responseType: "blob" });

export const engineeringTools = () => api.get("/api/engineering");
export const engineeringHistory = () => api.get("/api/engineering/scenarios");
export const runEngineering = (payload) =>
  api.post("/api/engineering", payload);
export const fetchWorkspace = () => api.get("/api/installer/workspace");

export async function loadCatalogue() {
  const rows = [];
  for (;;) {
    const { data } = await api.get("/api/catalogue", {
      params: { offset: rows.length },
    });
    rows.push(...data);
    if (data.length < 200) return rows;
  }
}
export const saveCatalogue = (items) => api.put("/api/catalogue", { items });
export const deleteEquipment = (sku) =>
  api.delete("/api/catalogue", { params: { sku } });

export const proposalApi = {
  packages: () => api.get("/api/proposals/packages"),
  save: (name, items) => api.put("/api/proposals/packages", { name, items }),
  remove: (name) => api.delete("/api/proposals/packages", { params: { name } }),
  history: (id) => api.get(`/api/proposals/${id}/history`),
  share: (id, body) => api.post(`/api/proposals/${id}/share`, body),
};

export const subscribe = (product) =>
  api.post("/api/billing/subscribe", { product });
export const renewalStatus = () => api.get("/api/billing/renewal");
export const billingHistory = () => api.get("/api/billing/history");

export const verificationApi = {
  status: () => api.get("/api/verification"),
  submit: (body) => api.post("/api/verification", body),
  queue: (status, page, workspace) =>
    api.get("/api/verification/admin", { params: { status, page, workspace } }),
  evidence: (id) => api.get("/api/verification/admin/" + id + "/evidence"),
  review: (id, body) => api.post("/api/verification/admin/" + id, body),
};

export const contactLead = (id) =>
  api.put(`/api/installer/leads/${id}/contact`);
export const alertApi = {
  get: () => api.get("/api/alerts"),
  update: (body) => api.put("/api/alerts", body),
  connect: () => api.post("/api/alerts/connect"),
};

export const bidApi = {
  list: () => api.get("/api/billing/comparisons/installer"),
  send: (id, body) =>
    api.post("/api/billing/comparisons/installer/" + id, body),
};

export const adminApi = {
  overview: () => api.get("/api/admin"),
  records: (params) => api.post("/api/admin/records", params),
  grant: (id, body) => api.post("/api/admin/access/" + id, body),
  resolve: (id, resolution) =>
    api.post("/api/admin/complaints/" + id + "/resolve", { resolution }),
};

export const studio = {
  library: (shared = false) =>
    api.get("/api/studio/" + (shared ? "shared" : "library")),
  update: (shared, payload) =>
    api.post("/api/studio/" + (shared ? "shared" : "library"), payload),
  history: () => api.get("/api/studio/history"),
  open: (id) => api.get("/api/studio/history/" + id),
  calculate: (payload) => api.post("/api/studio/study", payload),
  pdf: (id, index, type) =>
    api.get("/api/studio/history/" + id + "/" + index + "/" + type, {
      responseType: "blob",
    }),
};
