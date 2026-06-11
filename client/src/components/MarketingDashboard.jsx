import { useMemo, useState } from 'react';
import { CheckCircle2, Eye, Loader2, Send, X } from 'lucide-react';

import { approveAndSendCampaign } from '../services/marketingApi.js';

const statusStyles = {
  Draft: 'bg-amber-50 text-amber-700 ring-amber-200',
  Approved: 'bg-sky-50 text-sky-700 ring-sky-200',
  Sent: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
};

const formatTargetUser = (targetUser) => {
  if (!targetUser) return 'Unknown';
  return targetUser.name || [targetUser.firstName, targetUser.lastName].filter(Boolean).join(' ') || targetUser.email;
};

function MarketingDashboard({ campaigns, isLoading, onCampaignUpdated }) {
  const [selectedCampaign, setSelectedCampaign] = useState(null);
  const [sendingId, setSendingId] = useState('');
  const [error, setError] = useState('');

  const sortedCampaigns = useMemo(() => campaigns || [], [campaigns]);

  const handleSend = async (campaign) => {
    try {
      setError('');
      setSendingId(campaign._id);
      await approveAndSendCampaign({
        campaignId: campaign._id,
        approvedBy: campaign.targetUser?._id,
      });
      await onCampaignUpdated();
      setSelectedCampaign(null);
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message);
    } finally {
      setSendingId('');
    }
  };

  return (
    <section className="rounded-md border border-line bg-white shadow-panel">
      <div className="flex flex-col gap-2 border-b border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold">Campaign Queue</h2>
          <p className="mt-1 text-sm text-slate-500">{sortedCampaigns.length} generated campaigns</p>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <CheckCircle2 className="h-4 w-4 text-teal" />
          Newest first
        </div>
      </div>

      {error ? (
        <div className="mx-4 mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <table className="min-w-full table-fixed divide-y divide-line">
          <thead className="bg-slate-50">
            <tr>
              <th className="w-40 px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500">Type</th>
              <th className="w-48 px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500">Target User</th>
              <th className="min-w-80 px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500">Subject Line</th>
              <th className="w-32 px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500">Status</th>
              <th className="w-36 px-4 py-3 text-right text-xs font-semibold uppercase text-slate-500">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line bg-white">
            {isLoading ? (
              Array.from({ length: 4 }).map((_, index) => (
                <tr key={index}>
                  <td className="px-4 py-4"><div className="h-4 w-24 animate-pulse rounded bg-slate-200" /></td>
                  <td className="px-4 py-4"><div className="h-4 w-32 animate-pulse rounded bg-slate-200" /></td>
                  <td className="px-4 py-4"><div className="h-4 w-full animate-pulse rounded bg-slate-200" /></td>
                  <td className="px-4 py-4"><div className="h-6 w-16 animate-pulse rounded-full bg-slate-200" /></td>
                  <td className="px-4 py-4"><div className="ml-auto h-8 w-24 animate-pulse rounded bg-slate-200" /></td>
                </tr>
              ))
            ) : sortedCampaigns.length === 0 ? (
              <tr>
                <td className="px-4 py-10 text-center text-sm text-slate-500" colSpan="5">
                  No campaigns generated yet.
                </td>
              </tr>
            ) : (
              sortedCampaigns.map((campaign) => (
                <tr className="hover:bg-slate-50" key={campaign._id}>
                  <td className="px-4 py-4 text-sm font-medium">{campaign.campaignType}</td>
                  <td className="px-4 py-4 text-sm text-slate-600">{formatTargetUser(campaign.targetUser)}</td>
                  <td className="px-4 py-4">
                    <button
                      className="flex max-w-full items-center gap-2 text-left text-sm font-medium text-ink hover:text-teal"
                      type="button"
                      onClick={() => setSelectedCampaign(campaign)}
                    >
                      <Eye className="h-4 w-4 shrink-0 text-slate-400" />
                      <span className="truncate">{campaign.generatedSubjectLine}</span>
                    </button>
                  </td>
                  <td className="px-4 py-4">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${statusStyles[campaign.status] || 'bg-slate-50 text-slate-700 ring-slate-200'}`}>
                      {campaign.status}
                    </span>
                  </td>
                  <td className="px-4 py-4 text-right">
                    <button
                      className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-line px-3 text-sm font-medium transition hover:border-teal hover:text-teal disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                      type="button"
                      disabled={campaign.status === 'Sent' || sendingId === campaign._id}
                      onClick={() => handleSend(campaign)}
                    >
                      {sendingId === campaign._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      Send
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selectedCampaign ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4 py-6">
          <div className="flex max-h-full w-full max-w-2xl flex-col rounded-md bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-teal">{selectedCampaign.campaignType}</p>
                <h3 className="mt-1 break-words text-lg font-semibold">{selectedCampaign.generatedSubjectLine}</h3>
              </div>
              <button
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line text-slate-500 transition hover:border-ink hover:text-ink"
                type="button"
                onClick={() => setSelectedCampaign(null)}
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto px-5 py-4">
              <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
                {selectedCampaign.generatedBodyContent}
              </p>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:justify-end">
              <button
                className="inline-flex h-10 items-center justify-center rounded-md border border-line px-4 text-sm font-medium transition hover:border-ink"
                type="button"
                onClick={() => setSelectedCampaign(null)}
              >
                Close
              </button>
              <button
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-teal px-4 text-sm font-semibold text-white transition hover:bg-teal/90 disabled:cursor-not-allowed disabled:bg-slate-300"
                type="button"
                disabled={selectedCampaign.status === 'Sent' || sendingId === selectedCampaign._id}
                onClick={() => handleSend(selectedCampaign)}
              >
                {sendingId === selectedCampaign._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Approve & Send
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default MarketingDashboard;
