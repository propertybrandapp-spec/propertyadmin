import { useState, useEffect } from "react";
import AdminLayout from "./AdminLayout";
import { fetchAdminSiteSettings, updateRentalAgreementSettings } from "../../lib/siteContent";
import { uploadToR2, validateDocumentFile } from "../../lib/r2Upload";

export default function AdminRentalAgreement({ onNavigate, onLogout, adminProfile }) {
  const [settingsId, setSettingsId] = useState(null);
  const [pdfUrl, setPdfUrl] = useState("");
  const [title, setTitle] = useState("Standard Residential Rent Agreement");
  const [notes, setNotes] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    fetchAdminSiteSettings().then(({ data }) => {
      if (data) {
        setSettingsId(data.dbId || null);
        setPdfUrl(data.rentalAgreementPdfUrl || "");
        setTitle(data.rentalAgreementTitle || "Standard Residential Rent Agreement");
        setNotes(data.rentalAgreementNotes || "");
        setUpdatedAt(data.rentalAgreementUpdatedAt || null);
      }
      setLoading(false);
    });
  }, []);

  async function handleFileSelect(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const validationError = validateDocumentFile(file, 15);
    if (validationError) {
      setMessage({ type: "error", text: validationError });
      return;
    }

    setMessage(null);
    setUploading(true);
    const res = await uploadToR2(file, "documents");
    setUploading(false);

    if (res?.error) {
      setMessage({ type: "error", text: res.error });
      return;
    }
    if (res?.url) {
      setPdfUrl(res.url);
      setMessage({ type: "success", text: `Uploaded "${file.name}". Click "Save Rental Agreement PDF" to publish it on the website.` });
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setMessage(null);
    setSaving(true);
    const { data, error } = await updateRentalAgreementSettings(settingsId, {
      pdfUrl: pdfUrl.trim(),
      title: title.trim() || "Standard Residential Rent Agreement",
      notes: notes.trim(),
    });
    setSaving(false);

    if (error) {
      const msg = error.message || "Could not save Rental Agreement PDF.";
      if (msg.includes("rental_agreement")) {
        setMessage({
          type: "error",
          text: "Database columns missing — please run migration_040_rental_pdf_plots_stage_community.sql in Supabase SQL Editor first, then save again.",
        });
      } else {
        setMessage({ type: "error", text: msg });
      }
      return;
    }

    if (data) {
      setSettingsId(data.dbId || settingsId);
      setPdfUrl(data.rentalAgreementPdfUrl || "");
      setTitle(data.rentalAgreementTitle || title);
      setNotes(data.rentalAgreementNotes || "");
      setUpdatedAt(data.rentalAgreementUpdatedAt || new Date().toISOString());
    }
    setMessage({ type: "success", text: "Rental Agreement PDF settings saved and published to RentReady™ on the website." });
  }

  return (
    <AdminLayout
      activePage="rental-agreement"
      onNavigate={onNavigate}
      onLogout={onLogout}
      adminProfile={adminProfile}
      title="Rental Agreement PDF"
      subtitle="Upload or update the official Rental Agreement PDF available to visitors in RentReady™"
    >
      {loading ? (
        <div className="rounded-2xl p-8 text-center text-sm" style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", color: "#6B7280" }}>
          Loading Rental Agreement settings...
        </div>
      ) : (
        <div className="max-w-3xl space-y-6">
          <div className="rounded-2xl p-6 space-y-5" style={{ background: "#FFFFFF", border: "1px solid #E2E8F0" }}>
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4" style={{ borderBottom: "1px solid #E2E8F0" }}>
              <div>
                <h2 className="text-base font-bold" style={{ color: "#1F2937" }}>Official Rental Agreement PDF Document</h2>
                <p className="text-xs mt-1" style={{ color: "#6B7280" }}>
                  Upload a ready-to-download PDF draft or paste an external document link. Visitors on the website&apos;s RentReady™ page can preview and download this PDF directly.
                </p>
              </div>
              {updatedAt && (
                <span className="text-[11px] font-semibold px-3 py-1 rounded-full shrink-0" style={{ background: "#EFF6FF", color: "#1565C0" }}>
                  Last updated {new Date(updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                </span>
              )}
            </div>

            {message && (
              <div
                className="px-4 py-3 rounded-xl text-xs font-semibold"
                style={{
                  background: message.type === "success" ? "#F0FDF4" : "#FEE2E2",
                  color: message.type === "success" ? "#15803D" : "#DC2626",
                  border: `1px solid ${message.type === "success" ? "#BBF7D0" : "#FECACA"}`,
                }}
              >
                {message.text}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-5">
              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: "#1F2937" }}>
                  Agreement Document Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Standard 11-Month Residential Rent Agreement (2026)"
                  className="w-full text-sm px-3.5 py-2.5 rounded-xl focus:outline-none focus:ring-2"
                  style={{ border: "1px solid #E2E8F0", color: "#1F2937" }}
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: "#1F2937" }}>
                  Upload Rental Agreement PDF or Paste Link
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={pdfUrl}
                    onChange={(e) => setPdfUrl(e.target.value)}
                    placeholder="https://... or click Upload PDF →"
                    className="flex-1 text-sm px-3.5 py-2.5 rounded-xl focus:outline-none focus:ring-2"
                    style={{ border: "1px solid #E2E8F0", color: "#1F2937" }}
                  />
                  <label
                    className="inline-flex items-center justify-center gap-2 text-xs font-bold px-4 py-2.5 rounded-xl cursor-pointer shrink-0 transition hover:opacity-90"
                    style={{ background: "#EFF6FF", color: "#1565C0", border: "1px solid #BFDBFE" }}
                  >
                    <span>{uploading ? "Uploading..." : "📄 Upload PDF"}</span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      disabled={uploading}
                      onChange={handleFileSelect}
                    />
                  </label>
                  {pdfUrl && (
                    <button
                      type="button"
                      onClick={() => setPdfUrl("")}
                      className="text-xs font-bold px-3.5 py-2.5 rounded-xl shrink-0"
                      style={{ background: "#FEF2F2", color: "#DC2626", border: "1px solid #FECACA" }}
                    >
                      Remove
                    </button>
                  )}
                </div>
                <p className="text-[11px] mt-1.5" style={{ color: "#6B7280" }}>
                  Supports PDF files up to 15 MB or direct HTTPS URLs.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: "#1F2937" }}>
                  Notes / Instructions for Tenants &amp; Landlords (Optional)
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Print on ₹100 / ₹500 e-Stamp paper depending on state guidelines. Valid for residential 11-month leave & license agreements."
                  className="w-full text-sm px-3.5 py-2.5 rounded-xl focus:outline-none focus:ring-2 resize-none"
                  style={{ border: "1px solid #E2E8F0", color: "#1F2937" }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="text-sm font-bold px-5 py-2.5 rounded-xl text-white transition cursor-pointer disabled:opacity-60"
                  style={{ background: "#1565C0" }}
                >
                  {saving ? "Saving..." : "Save Rental Agreement PDF"}
                </button>
                {pdfUrl && (
                  <a
                    href={pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold px-4 py-2.5 rounded-xl transition"
                    style={{ background: "#F8FAFC", color: "#1565C0", border: "1px solid #E2E8F0" }}
                  >
                    Open Current PDF ↗
                  </a>
                )}
              </div>
            </form>
          </div>

          {pdfUrl && (
            <div className="rounded-2xl p-6 space-y-3" style={{ background: "#FFFFFF", border: "1px solid #E2E8F0" }}>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold" style={{ color: "#1F2937" }}>PDF Preview</h3>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Active on Website
                </span>
              </div>
              <div className="w-full h-[460px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <iframe src={pdfUrl} title={title || "Rental Agreement PDF Preview"} className="w-full h-full border-0" />
              </div>
            </div>
          )}
        </div>
      )}
    </AdminLayout>
  );
}
