import { useCallback, useEffect, useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';
import VendorDashboard from './components/VendorDashboard.jsx';
import CampaignGenerator from './components/CampaignGenerator.jsx';
import MarketingDashboard from './components/MarketingDashboard.jsx';
import ProcurementDashboard from './components/ProcurementDashboard.jsx';
import StorefrontWorkflow from './components/StorefrontWorkflow.jsx';
import { fetchCampaigns } from './services/marketingApi.js';
import TicketTriageComponent from './components/TicketTriageComponent.jsx';

function App() {
  const [campaigns, setCampaigns] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const loadCampaigns = useCallback(async () => {
    try {
      setError('');
      setIsLoading(true);
      const response = await fetchCampaigns();
      setCampaigns(response);
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCampaigns();
  }, [loadCampaigns]);

  return (
    <main className="min-h-screen bg-mist text-ink">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-semibold text-teal">
              <BarChart3 className="h-4 w-4" />
              Shared Workflow Dashboard
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-normal sm:text-3xl">
              Workflow Review Console
            </h1>
          </div>
          <button
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-line bg-white px-3 text-sm font-medium shadow-panel transition hover:border-teal hover:text-teal"
            type="button"
            onClick={loadCampaigns}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh Campaigns
          </button>
        </header>

        {error ? (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <StorefrontWorkflow />
        <CampaignGenerator onCampaignCreated={loadCampaigns} />
        <MarketingDashboard
          campaigns={campaigns}
          isLoading={isLoading}
          onCampaignUpdated={loadCampaigns}
        />
        <ProcurementDashboard />
        <VendorDashboard />
        <TicketTriageComponent />
      </div>
    </main>
  );
}

export default App;
