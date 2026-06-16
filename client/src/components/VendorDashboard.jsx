import { useState, useEffect, useCallback } from "react";

const API_BASE = import.meta?.env?.VITE_API_BASE_URL || "http://localhost:5050";

// ─── Helpers ──────────────────────────────────────────────────────────────
const api = async (path, opts = {}) => {
  const res = await fetch(`${API_BASE}/api/vendors${path}`, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Something went wrong");
  return json;
};

const statusColor = {
  Open: { bg: "#E8F4FD", text: "#1565C0", dot: "#1E88E5" },
  Comparing: { bg: "#FFF8E1", text: "#E65100", dot: "#FFA726" },
  Decided: { bg: "#E8F5E9", text: "#1B5E20", dot: "#43A047" },
  Cancelled: { bg: "#FAFAFA", text: "#757575", dot: "#BDBDBD" },
};

const urgencyIcon = { critical: "🔴", medium: "🟡", low: "🟢" };

// ─── Sub-components ───────────────────────────────────────────────────────

function Badge({ status }) {
  const c = statusColor[status] || statusColor.Open;
  return (
    <span style={{
      background: c.bg, color: c.text,
      borderRadius: 20, padding: "3px 10px",
      fontSize: 12, fontWeight: 600, display: "inline-flex",
      alignItems: "center", gap: 5,
    }}>
      <span style={{ width: 7, height: 7, borderRadius: "50%", background: c.dot, display: "inline-block" }} />
      {status}
    </span>
  );
}

function ScoreBar({ score }) {
  if (score == null) return <span style={{ color: "#9E9E9E", fontSize: 13 }}>—</span>;
  const color = score >= 70 ? "#43A047" : score >= 45 ? "#FFA726" : "#E53935";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div style={{
        flex: 1, height: 8, background: "#EEEEEE", borderRadius: 4, overflow: "hidden"
      }}>
        <div style={{
          width: `${score}%`, height: "100%",
          background: color, borderRadius: 4,
          transition: "width 0.6s ease"
        }} />
      </div>
      <span style={{ fontSize: 13, fontWeight: 700, color, minWidth: 28 }}>{score}</span>
    </div>
  );
}

function QuotationCard({ q, isWinner, isAiPick }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div style={{
      border: isWinner ? "2px solid #43A047" : "1.5px solid #E0E0E0",
      borderRadius: 12, padding: "14px 16px", marginBottom: 10,
      background: isWinner ? "#F1F8E9" : "#FAFAFA",
      position: "relative",
    }}>
      {isAiPick && (
        <div style={{
          position: "absolute", top: -10, right: 12,
          background: "#1565C0", color: "#fff",
          fontSize: 11, fontWeight: 700, padding: "2px 10px",
          borderRadius: 20,
        }}>⭐ AI Pick</div>
      )}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 15, color: "#212121" }}>{q.vendorName}</div>
          {q.vendorEmail && <div style={{ fontSize: 12, color: "#757575" }}>{q.vendorEmail}</div>}
        </div>
        <ScoreBar score={q.aiScore} />
      </div>

      <div style={{
        display: "grid", gridTemplateColumns: "1fr 1fr 1fr",
        gap: 10, marginBottom: 8,
      }}>
        {[
          ["Price / Unit", q.pricePerUnit != null ? `₹${q.pricePerUnit.toLocaleString()}` : "—"],
          ["Total Cost", q.totalCost != null ? `₹${q.totalCost.toLocaleString()}` : "—"],
          ["Delivery", q.deliveryDays != null ? `${q.deliveryDays} days` : "—"],
        ].map(([label, val]) => (
          <div key={label} style={{
            background: "#fff", border: "1px solid #E0E0E0",
            borderRadius: 8, padding: "8px 10px", textAlign: "center",
          }}>
            <div style={{ fontSize: 11, color: "#9E9E9E", marginBottom: 2 }}>{label}</div>
            <div style={{ fontWeight: 700, fontSize: 14, color: "#212121" }}>{val}</div>
          </div>
        ))}
      </div>

      {q.aiScoreReasoning && (
        <div style={{ fontSize: 12, color: "#546E7A", fontStyle: "italic", marginBottom: 6 }}>
          "{q.aiScoreReasoning}"
        </div>
      )}

      <button
        onClick={() => setExpanded(!expanded)}
        style={{
          background: "none", border: "none", color: "#1565C0",
          fontSize: 12, cursor: "pointer", padding: 0,
        }}
      >
        {expanded ? "▲ Hide raw reply" : "▼ Show raw reply"}
      </button>

      {expanded && (
        <div style={{
          marginTop: 8, background: "#F5F5F5", borderRadius: 8,
          padding: "10px 12px", fontSize: 12, color: "#424242",
          whiteSpace: "pre-wrap", fontFamily: "monospace",
          maxHeight: 140, overflowY: "auto",
        }}>
          {q.rawReplyText}
        </div>
      )}
    </div>
  );
}

function NegotiationDetail({ neg, onRefresh }) {
  const [vendorName, setVendorName] = useState("");
  const [vendorEmail, setVendorEmail] = useState("");
  const [rawReply, setRawReply] = useState("");
  const [loading, setLoading] = useState(false);
  const [compareLoading, setCompareLoading] = useState(false);
  const [decideLoading, setDecideLoading] = useState(false);
  const [error, setError] = useState("");
  const [decideVendor, setDecideVendor] = useState("");

  const addQuotation = async () => {
    if (!vendorName.trim() || !rawReply.trim()) {
      setError("Vendor name and their reply are required.");
      return;
    }
    setLoading(true); setError("");
    try {
      await api(`/negotiations/${neg._id}/quotations`, {
        method: "POST",
        body: JSON.stringify({ vendorName: vendorName.trim(), vendorEmail: vendorEmail.trim(), rawReplyText: rawReply.trim() }),
      });
      setVendorName(""); setVendorEmail(""); setRawReply("");
      onRefresh();
    } catch (e) { setError(e.message); }
    setLoading(false);
  };

  const runCompare = async () => {
    setCompareLoading(true); setError("");
    try {
      await api(`/negotiations/${neg._id}/compare`, { method: "POST" });
      onRefresh();
    } catch (e) { setError(e.message); }
    setCompareLoading(false);
  };

  const decide = async () => {
    if (!decideVendor) { setError("Select a vendor to finalise."); return; }
    setDecideLoading(true); setError("");
    try {
      await api(`/negotiations/${neg._id}/decide`, {
        method: "POST",
        body: JSON.stringify({ decidedVendor: decideVendor }),
      });
      onRefresh();
    } catch (e) { setError(e.message); }
    setDecideLoading(false);
  };

  const cancel = async () => {
    if (!confirm("Cancel this negotiation?")) return;
    try {
      await api(`/negotiations/${neg._id}/cancel`, { method: "PATCH" });
      onRefresh();
    } catch (e) { setError(e.message); }
  };

  const isDecided = neg.status === "Decided";
  const isCancelled = neg.status === "Cancelled";
  const locked = isDecided || isCancelled;

  return (
    <div style={{ padding: "0 0 24px" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, color: "#212121" }}>{neg.productName}</h2>
          <div style={{ color: "#757575", fontSize: 13, marginTop: 4 }}>
            {neg.quantityNeeded} units requested
            {neg.decidedAt && (
              <span style={{ marginLeft: 12 }}>
                · Decided {new Date(neg.decidedAt).toLocaleDateString()}
              </span>
            )}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <Badge status={neg.status} />
          {!locked && (
            <button onClick={cancel} style={{
              background: "none", border: "1px solid #E0E0E0",
              borderRadius: 8, padding: "5px 12px",
              fontSize: 12, color: "#757575", cursor: "pointer",
            }}>Cancel</button>
          )}
        </div>
      </div>

      {/* AI Recommendation Banner */}
      {neg.aiRecommendedVendor && (
        <div style={{
          background: "linear-gradient(135deg, #E3F2FD, #E8F5E9)",
          border: "1.5px solid #B3C8E8", borderRadius: 12,
          padding: "12px 16px", marginBottom: 16,
        }}>
          <div style={{ fontWeight: 700, color: "#1565C0", fontSize: 14, marginBottom: 4 }}>
            🤖 AI Recommends: {neg.aiRecommendedVendor}
          </div>
          <div style={{ fontSize: 13, color: "#37474F" }}>{neg.aiComparisonSummary}</div>
        </div>
      )}

      {/* Decided banner */}
      {isDecided && (
        <div style={{
          background: "#E8F5E9", border: "1.5px solid #A5D6A7",
          borderRadius: 12, padding: "12px 16px", marginBottom: 16,
          fontWeight: 600, color: "#1B5E20", fontSize: 14,
        }}>
          ✅ Selected vendor: {neg.decidedVendor}
        </div>
      )}

      {error && (
        <div style={{
          background: "#FFEBEE", border: "1px solid #FFCDD2",
          borderRadius: 8, padding: "10px 14px", marginBottom: 12,
          color: "#C62828", fontSize: 13,
        }}>{error}</div>
      )}

      {/* Quotation list */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontWeight: 700, fontSize: 14, color: "#424242", marginBottom: 10 }}>
          Quotations ({neg.quotations?.length || 0})
        </div>
        {neg.quotations?.length === 0 && (
          <div style={{
            textAlign: "center", padding: "24px 16px",
            color: "#9E9E9E", fontSize: 13,
            border: "1.5px dashed #E0E0E0", borderRadius: 12,
          }}>
            No quotations yet. Paste a vendor's reply below to add one.
          </div>
        )}
        {neg.quotations?.map((q) => (
          <QuotationCard
            key={q._id}
            q={q}
            isWinner={neg.decidedVendor === q.vendorName}
            isAiPick={neg.aiRecommendedVendor === q.vendorName}
          />
        ))}
      </div>

      {/* AI Compare button */}
      {!locked && neg.quotations?.length >= 1 && (
        <button
          onClick={runCompare}
          disabled={compareLoading}
          style={{
            width: "100%", padding: "12px",
            background: compareLoading ? "#90CAF9" : "linear-gradient(135deg, #1565C0, #1E88E5)",
            color: "#fff", border: "none", borderRadius: 10,
            fontWeight: 700, fontSize: 14, cursor: compareLoading ? "not-allowed" : "pointer",
            marginBottom: 16,
          }}
        >
          {compareLoading ? "🤖 AI is comparing vendors…" : "🤖 Run AI Comparison"}
        </button>
      )}

      {/* Decide form */}
      {!locked && neg.quotations?.length >= 1 && (
        <div style={{
          background: "#F9FBE7", border: "1.5px solid #DCE775",
          borderRadius: 12, padding: "14px 16px", marginBottom: 20,
        }}>
          <div style={{ fontWeight: 700, fontSize: 13, color: "#558B2F", marginBottom: 10 }}>
            Finalise Vendor
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <select
              value={decideVendor}
              onChange={(e) => setDecideVendor(e.target.value)}
              style={{
                flex: 1, padding: "8px 12px", border: "1.5px solid #DCE775",
                borderRadius: 8, fontSize: 13, background: "#fff",
              }}
            >
              <option value="">Select vendor…</option>
              {neg.quotations.map((q) => (
                <option key={q._id} value={q.vendorName}>{q.vendorName}</option>
              ))}
            </select>
            <button
              onClick={decide}
              disabled={decideLoading}
              style={{
                padding: "8px 18px",
                background: decideLoading ? "#A5D6A7" : "#2E7D32",
                color: "#fff", border: "none", borderRadius: 8,
                fontWeight: 700, fontSize: 13, cursor: "pointer",
              }}
            >
              {decideLoading ? "Saving…" : "Confirm"}
            </button>
          </div>
        </div>
      )}

      {/* Add quotation form */}
      {!locked && (
        <div style={{
          background: "#fff", border: "1.5px solid #E0E0E0",
          borderRadius: 12, padding: "16px",
        }}>
          <div style={{ fontWeight: 700, fontSize: 13, color: "#424242", marginBottom: 12 }}>
            + Add Vendor Quotation
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
            <div>
              <label style={{ fontSize: 12, color: "#616161", display: "block", marginBottom: 4 }}>Vendor Name *</label>
              <input
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                placeholder="e.g. Raj Supplies Pvt Ltd"
                style={{
                  width: "100%", padding: "8px 10px",
                  border: "1.5px solid #E0E0E0", borderRadius: 8,
                  fontSize: 13, boxSizing: "border-box",
                }}
              />
            </div>
            <div>
              <label style={{ fontSize: 12, color: "#616161", display: "block", marginBottom: 4 }}>Vendor Email</label>
              <input
                value={vendorEmail}
                onChange={(e) => setVendorEmail(e.target.value)}
                placeholder="vendor@example.com"
                style={{
                  width: "100%", padding: "8px 10px",
                  border: "1.5px solid #E0E0E0", borderRadius: 8,
                  fontSize: 13, boxSizing: "border-box",
                }}
              />
            </div>
          </div>
          <div style={{ marginBottom: 12 }}>
            <label style={{ fontSize: 12, color: "#616161", display: "block", marginBottom: 4 }}>
              Vendor's Reply (paste the full email / message) *
            </label>
            <textarea
              value={rawReply}
              onChange={(e) => setRawReply(e.target.value)}
              rows={4}
              placeholder={"e.g. Dear team,\n\nWe can supply 100 units of Product X at ₹450/unit. Total: ₹45,000. Delivery in 7 days. 6-month warranty included.\n\nRegards,\nRaj Supplies"}
              style={{
                width: "100%", padding: "8px 10px",
                border: "1.5px solid #E0E0E0", borderRadius: 8,
                fontSize: 13, resize: "vertical", boxSizing: "border-box",
                fontFamily: "inherit",
              }}
            />
          </div>
          <button
            onClick={addQuotation}
            disabled={loading}
            style={{
              padding: "9px 20px",
              background: loading ? "#BDBDBD" : "#1565C0",
              color: "#fff", border: "none", borderRadius: 8,
              fontWeight: 700, fontSize: 13,
              cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            {loading ? "AI is parsing reply…" : "Add Quotation"}
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────────
export default function VendorDashboard() {
  const [negotiations, setNegotiations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [filterStatus, setFilterStatus] = useState("All");
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState("");

  // Create negotiation form
  const [showCreate, setShowCreate] = useState(false);
  const [newProductId, setNewProductId] = useState("");
  const [newProductName, setNewProductName] = useState("");
  const [newQty, setNewQty] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  const fetchNegotiations = useCallback(async () => {
    setLoadingList(true); setListError("");
    try {
      const data = await api("/negotiations");
      setNegotiations(data.data || []);
      // If the selected one was refreshed, update it
      setSelected((prev) =>
        prev ? (data.data || []).find((n) => n._id === prev._id) || prev : prev
      );
    } catch (e) { setListError(e.message); }
    setLoadingList(false);
  }, []);

  useEffect(() => { fetchNegotiations(); }, [fetchNegotiations]);

  const createNegotiation = async () => {
    if (!newProductId.trim() || !newQty || parseInt(newQty) < 1) {
      setCreateError("Product ID and quantity (≥1) are required.");
      return;
    }
    setCreating(true); setCreateError("");
    try {
      const data = await api("/negotiations", {
        method: "POST",
        body: JSON.stringify({ productId: newProductId.trim(), quantityNeeded: parseInt(newQty) }),
      });
      setShowCreate(false);
      setNewProductId(""); setNewProductName(""); setNewQty("");
      await fetchNegotiations();
      setSelected(data.data);
    } catch (e) { setCreateError(e.message); }
    setCreating(false);
  };

  const displayed = filterStatus === "All"
    ? negotiations
    : negotiations.filter((n) => n.status === filterStatus);

  return (
    <div style={{
      fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
      display: "flex", height: "100vh", overflow: "hidden",
      background: "#F5F7FA",
    }}>
      {/* Left panel */}
      <div style={{
        width: 320, minWidth: 280, borderRight: "1.5px solid #E0E0E0",
        background: "#fff", display: "flex", flexDirection: "column",
        overflow: "hidden",
      }}>
        {/* Header */}
        <div style={{
          padding: "18px 16px 14px",
          borderBottom: "1px solid #F0F0F0",
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 17, color: "#0D1B2A", letterSpacing: "-0.3px" }}>
                Vendor Negotiations
              </div>
              <div style={{ fontSize: 12, color: "#9E9E9E", marginTop: 2 }}>
                Workflow 4 · {negotiations.length} total
              </div>
            </div>
            <button
              onClick={() => { setShowCreate(true); setSelected(null); }}
              style={{
                background: "#1565C0", color: "#fff",
                border: "none", borderRadius: 8,
                padding: "7px 14px", fontWeight: 700,
                fontSize: 13, cursor: "pointer",
              }}
            >+ New</button>
          </div>

          {/* Status filter tabs */}
          <div style={{ display: "flex", gap: 4, marginTop: 12, flexWrap: "wrap" }}>
            {["All", "Open", "Comparing", "Decided", "Cancelled"].map((s) => (
              <button
                key={s}
                onClick={() => setFilterStatus(s)}
                style={{
                  padding: "4px 10px", borderRadius: 20,
                  border: "1.5px solid",
                  borderColor: filterStatus === s ? "#1565C0" : "#E0E0E0",
                  background: filterStatus === s ? "#E3F2FD" : "#fff",
                  color: filterStatus === s ? "#1565C0" : "#757575",
                  fontSize: 12, fontWeight: 600, cursor: "pointer",
                }}
              >{s}</button>
            ))}
          </div>
        </div>

        {/* List */}
        <div style={{ flex: 1, overflowY: "auto", padding: "8px 0" }}>
          {loadingList && (
            <div style={{ padding: 24, textAlign: "center", color: "#9E9E9E", fontSize: 13 }}>
              Loading…
            </div>
          )}
          {listError && (
            <div style={{
              margin: 12, padding: "10px 12px",
              background: "#FFEBEE", borderRadius: 8,
              color: "#C62828", fontSize: 13,
            }}>
              {listError}
            </div>
          )}
          {!loadingList && displayed.length === 0 && (
            <div style={{ padding: 24, textAlign: "center", color: "#9E9E9E", fontSize: 13 }}>
              No negotiations found.
            </div>
          )}
          {displayed.map((n) => {
            const isActive = selected?._id === n._id;
            return (
              <div
                key={n._id}
                onClick={() => { setSelected(n); setShowCreate(false); }}
                style={{
                  padding: "12px 16px",
                  background: isActive ? "#E3F2FD" : "transparent",
                  borderLeft: isActive ? "3px solid #1565C0" : "3px solid transparent",
                  cursor: "pointer",
                  transition: "background 0.15s",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div style={{
                    fontWeight: 600, fontSize: 14, color: "#212121",
                    flex: 1, marginRight: 8,
                  }}>
                    {n.productName}
                  </div>
                  <Badge status={n.status} />
                </div>
                <div style={{ fontSize: 12, color: "#9E9E9E", marginTop: 4 }}>
                  {n.quantityNeeded} units
                  {n.quotations?.length > 0 && ` · ${n.quotations.length} quote${n.quotations.length > 1 ? "s" : ""}`}
                  {n.aiRecommendedVendor && (
                    <span style={{ color: "#1565C0", marginLeft: 6 }}>⭐ {n.aiRecommendedVendor}</span>
                  )}
                </div>
                <div style={{ fontSize: 11, color: "#BDBDBD", marginTop: 2 }}>
                  {new Date(n.createdAt).toLocaleDateString()}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right panel */}
      <div style={{ flex: 1, overflowY: "auto", padding: "24px 28px" }}>
        {showCreate && (
          <div style={{ maxWidth: 520 }}>
            <h2 style={{ margin: "0 0 20px", fontSize: 20, color: "#212121" }}>
              New Negotiation
            </h2>
            <div style={{
              background: "#fff", border: "1.5px solid #E0E0E0",
              borderRadius: 14, padding: "20px 22px",
            }}>
              <div style={{ marginBottom: 14 }}>
                <label style={{ fontSize: 13, fontWeight: 600, color: "#424242", display: "block", marginBottom: 6 }}>
                  Product ID (MongoDB ObjectId) *
                </label>
                <input
                  value={newProductId}
                  onChange={(e) => setNewProductId(e.target.value)}
                  placeholder="e.g. 6507c..."
                  style={{
                    width: "100%", padding: "9px 12px",
                    border: "1.5px solid #E0E0E0", borderRadius: 8,
                    fontSize: 13, boxSizing: "border-box", fontFamily: "monospace",
                  }}
                />
              </div>
              <div style={{ marginBottom: 14 }}>
                <label style={{ fontSize: 13, fontWeight: 600, color: "#424242", display: "block", marginBottom: 6 }}>
                  Quantity Needed *
                </label>
                <input
                  type="number"
                  min="1"
                  value={newQty}
                  onChange={(e) => setNewQty(e.target.value)}
                  placeholder="e.g. 100"
                  style={{
                    width: "100%", padding: "9px 12px",
                    border: "1.5px solid #E0E0E0", borderRadius: 8,
                    fontSize: 13, boxSizing: "border-box",
                  }}
                />
              </div>
              {createError && (
                <div style={{
                  background: "#FFEBEE", borderRadius: 8,
                  padding: "9px 12px", color: "#C62828",
                  fontSize: 13, marginBottom: 14,
                }}>{createError}</div>
              )}
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  onClick={createNegotiation}
                  disabled={creating}
                  style={{
                    padding: "10px 22px",
                    background: creating ? "#BDBDBD" : "#1565C0",
                    color: "#fff", border: "none", borderRadius: 8,
                    fontWeight: 700, fontSize: 14,
                    cursor: creating ? "not-allowed" : "pointer",
                  }}
                >
                  {creating ? "Creating…" : "Create Negotiation"}
                </button>
                <button
                  onClick={() => setShowCreate(false)}
                  style={{
                    padding: "10px 16px",
                    background: "#F5F5F5", color: "#616161",
                    border: "1.5px solid #E0E0E0", borderRadius: 8,
                    fontWeight: 600, fontSize: 14, cursor: "pointer",
                  }}
                >Cancel</button>
              </div>
            </div>
          </div>
        )}

        {selected && !showCreate && (
          <NegotiationDetail
            key={selected._id}
            neg={selected}
            onRefresh={fetchNegotiations}
          />
        )}

        {!selected && !showCreate && (
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "center",
            height: "60%", flexDirection: "column", gap: 12, color: "#9E9E9E",
          }}>
            <div style={{ fontSize: 40 }}>📋</div>
            <div style={{ fontSize: 15, fontWeight: 600 }}>Select a negotiation</div>
            <div style={{ fontSize: 13 }}>or click <strong>+ New</strong> to start one</div>
          </div>
        )}
      </div>
    </div>
  );
}
