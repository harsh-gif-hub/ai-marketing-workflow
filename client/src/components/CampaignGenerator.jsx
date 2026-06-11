import { useState } from 'react';
import { Loader2, MailPlus, MessageSquarePlus } from 'lucide-react';

import {
  generateAbandonmentCampaign,
  generateCrossSellCampaign,
} from '../services/marketingApi.js';

const defaultCart = {
  items: [
    {
      productName: 'Insulated Travel Mug',
      quantity: 1,
      price: 22,
    },
  ],
  totalAmount: 22,
};

function CampaignGenerator({ onCampaignCreated }) {
  const [crossSellForm, setCrossSellForm] = useState({
    userId: '',
    orderId: '',
  });
  const [abandonmentForm, setAbandonmentForm] = useState({
    userId: '',
    cartJson: JSON.stringify(defaultCart, null, 2),
  });
  const [loadingAction, setLoadingAction] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const updateCrossSellField = (event) => {
    setCrossSellForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  };

  const updateAbandonmentField = (event) => {
    setAbandonmentForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  };

  const handleCrossSell = async () => {
    try {
      setError('');
      setMessage('');
      setLoadingAction('cross-sell');
      await generateCrossSellCampaign(crossSellForm);
      setMessage('Cross-sell draft generated.');
      await onCampaignCreated();
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message);
    } finally {
      setLoadingAction('');
    }
  };

  const handleAbandonment = async () => {
    try {
      setError('');
      setMessage('');
      setLoadingAction('abandonment');
      const cart = JSON.parse(abandonmentForm.cartJson);
      await generateAbandonmentCampaign({
        userId: abandonmentForm.userId,
        cart,
      });
      setMessage('Abandoned-cart draft generated.');
      await onCampaignCreated();
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message);
    } finally {
      setLoadingAction('');
    }
  };

  const isCrossSellDisabled = loadingAction || !crossSellForm.userId || !crossSellForm.orderId;
  const isAbandonmentDisabled = loadingAction || !abandonmentForm.userId || !abandonmentForm.cartJson;

  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="rounded-md border border-line bg-white p-4 shadow-panel">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Generate Cross-Sell</h2>
            <p className="mt-1 text-sm text-slate-500">Email copy based on a recent order.</p>
          </div>
          <MailPlus className="h-5 w-5 text-teal" />
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium">
            User ID
            <input
              className="mt-1 h-10 w-full rounded-md border border-line px-3 text-sm outline-none transition focus:border-teal focus:ring-2 focus:ring-teal/10"
              name="userId"
              value={crossSellForm.userId}
              onChange={updateCrossSellField}
            />
          </label>
          <label className="text-sm font-medium">
            Order ID
            <input
              className="mt-1 h-10 w-full rounded-md border border-line px-3 text-sm outline-none transition focus:border-teal focus:ring-2 focus:ring-teal/10"
              name="orderId"
              value={crossSellForm.orderId}
              onChange={updateCrossSellField}
            />
          </label>
        </div>

        <button
          className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-teal px-3 text-sm font-semibold text-white transition hover:bg-teal/90 disabled:cursor-not-allowed disabled:bg-slate-300"
          type="button"
          disabled={isCrossSellDisabled}
          onClick={handleCrossSell}
        >
          {loadingAction === 'cross-sell' ? <Loader2 className="h-4 w-4 animate-spin" /> : <MailPlus className="h-4 w-4" />}
          Generate Cross-Sell
        </button>
      </div>

      <div className="rounded-md border border-line bg-white p-4 shadow-panel">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Draft Abandoned Cart</h2>
            <p className="mt-1 text-sm text-slate-500">SMS copy from current cart contents.</p>
          </div>
          <MessageSquarePlus className="h-5 w-5 text-coral" />
        </div>

        <div className="mt-4 grid gap-3">
          <label className="text-sm font-medium">
            User ID
            <input
              className="mt-1 h-10 w-full rounded-md border border-line px-3 text-sm outline-none transition focus:border-teal focus:ring-2 focus:ring-teal/10"
              name="userId"
              value={abandonmentForm.userId}
              onChange={updateAbandonmentField}
            />
          </label>
          <label className="text-sm font-medium">
            Cart JSON
            <textarea
              className="mt-1 min-h-28 w-full resize-y rounded-md border border-line px-3 py-2 font-mono text-xs outline-none transition focus:border-teal focus:ring-2 focus:ring-teal/10"
              name="cartJson"
              value={abandonmentForm.cartJson}
              onChange={updateAbandonmentField}
            />
          </label>
        </div>

        <button
          className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-coral px-3 text-sm font-semibold text-white transition hover:bg-coral/90 disabled:cursor-not-allowed disabled:bg-slate-300"
          type="button"
          disabled={isAbandonmentDisabled}
          onClick={handleAbandonment}
        >
          {loadingAction === 'abandonment' ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquarePlus className="h-4 w-4" />}
          Draft Abandoned Cart
        </button>
      </div>

      {message || error ? (
        <div className="lg:col-span-2">
          <div className={`rounded-md border px-4 py-3 text-sm ${error ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
            {error || message}
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default CampaignGenerator;
