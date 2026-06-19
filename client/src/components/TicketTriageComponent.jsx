import React, { useState } from 'react';

const TicketTriageComponent = () => {
  // Define local hooks mirroring your old Streamlit input scopes
  const [ticketId, setTicketId] = useState('64b9f1a2e4b0d3a5f6e7c8b9');
  const [complaintText, setComplaintText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [responseData, setResponseData] = useState(null);

  const handleRunTriageAudit = async (e) => {
    e.preventDefault();
    setErrorMsg(null);
    setResponseData(null);

    // Validation matching our Python verification blocks
    if (!ticketId.trim() || !complaintText.trim()) {
      setErrorMsg('Validation failed: Both a valid Ticket ID reference and data body are required.');
      return;
    }

    setIsLoading(true);

    // Pull base URL target from settings, default to localhost API target gateway
    const backendBaseUrl = (typeof process !== 'undefined' && process.env ? process.env.REACT_APP_BACKEND_API_URL : null) || import.meta.env.VITE_TICKET_API_URL || 'http://localhost:8000';
    const endpointTarget = `${backendBaseUrl}/api/v1/tickets/triage`;

    try {
      const response = await fetch(endpointTarget, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ticket_id: ticketId.trim(),
          complaint_text: complaintText.trim(),
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Backend processing failure (${response.status}): ${errorText}`);
      }

      const data = await response.json();
      setResponseData(data);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to communicate with modular API endpoint gateway.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div style={{ padding: '20px', fontFamily: 'sans-serif', maxWidth: '800px', margin: '0 auto' }}>
      <h2>📋 Smart Customer Ticket Triage System</h2>
      <p style={{ color: '#555' }}>Automated ticket classification engine leveraging multi-agent policy audit validation chains.</p>
      
      <hr style={{ margin: '20px 0', border: '0', borderTop: '1px solid #ccc' }} />

      <form onSubmit={handleRunTriageAudit}>
        {/* Ticket Ref Field */}
        <div style={{ marginBottom: '15px' }}>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>
            Shared Collection Ticket Ref (ObjectId string):
          </label>
          <input
            type="text"
            value={ticketId}
            onChange={(e) => setTicketId(e.target.value)}
            style={{ width: '100%', padding: '8px', boxSizing: 'border-box' }}
          />
        </div>

        {/* Complaint Text Area View */}
        <div style={{ marginBottom: '15px' }}>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '5px' }}>
            Incoming Ticket Complaint Body Window:
          </label>
          <textarea
            rows="6"
            placeholder="Type your customer issue here (e.g., My package arrived but it contained the wrong item...)"
            value={complaintText}
            onChange={(e) => setComplaintText(e.target.value)}
            style={{ width: '100%', padding: '8px', boxSizing: 'border-box' }}
          />
        </div>

        {/* Action Form Button */}
        <button
          type="submit"
          disabled={isLoading}
          style={{
            backgroundColor: isLoading ? '#ccc' : '#007bff',
            color: '#fff',
            padding: '10px 15px',
            border: 'none',
            cursor: isLoading ? 'not-allowed' : 'pointer',
            fontSize: '16px',
            fontWeight: 'bold'
          }}
        >
          {isLoading ? 'Executing sequence across agents...' : '🚀 Run Policy Triage Audit'}
        </button>
      </form>

      {/* Conditional Output Components Tracking Streamlit Notification Banners */}
      {errorMsg && (
        <div style={{ marginTop: '20px', padding: '10px', backgroundColor: '#f8d7da', color: '#721c24', borderRadius: '4px' }}>
          <strong>Error:</strong> {errorMsg}
        </div>
      )}

      {responseData && (
        <div style={{ marginTop: '20px' }}>
          <div style={{ padding: '10px', backgroundColor: '#d4edda', color: '#155724', borderRadius: '4px', marginBottom: '15px' }}>
            🎯 Workflow execution pipeline finalized successfully.
          </div>

          <div style={{ padding: '15px', backgroundColor: '#d1ecf1', color: '#0c5460', borderRadius: '4px', marginBottom: '15px' }}>
            <strong>Associated System Metadata Tracking:</strong>
            <ul style={{ margin: '5px 0 0 20px', padding: '0' }}>
              <li>Ticket ID: {responseData.ticket_id}</li>
              <li>System Status: {responseData.status}</li>
              <li>Processed Timestamp: {responseData.processed_at}</li>
            </ul>
          </div>

          <h3>Final Audited Compliance Decision Block</h3>
          <pre style={{ backgroundColor: '#f8f9fa', padding: '15px', border: '1px solid #ddd', overflowX: 'auto', whiteSpace: 'pre-wrap' }}>
            <code>{responseData.ai_audit_output}</code>
          </pre>
        </div>
      )}
    </div>
  );
};

export default TicketTriageComponent;