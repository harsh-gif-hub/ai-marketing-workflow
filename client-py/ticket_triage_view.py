import os
import requests
import streamlit as st
from dotenv import load_dotenv  # <-- Added to properly import your .env configurations

# Explicitly load environment variables from your root .env file
load_dotenv()

def render_ticket_triage_component():
    """
    Reusable UI Component view. Designed to be easily dropped into a 
    shared app multi-tab portal layout without side-effects.
    """
    st.subheader("📋 Smart Customer Ticket Triage System")
    st.markdown("Automated ticket classification engine leveraging multi-agent policy audit validation chains.")

    # Retrieve decoupled cluster url target via environment settings
    backend_base_url = os.getenv("BACKEND_API_URL", "http://localhost:8000")
    endpoint_target = f"{backend_base_url}/api/v1/tickets/triage"

    # Input elements
    mock_ticket_id = st.text_input("Shared Collection Ticket Ref (ObjectId string):", value="64b9f1a2e4b0d3a5f6e7c8b9")
    
    # CHANGED: Swapped 'value' for 'placeholder' to leave the field completely blank for the user!
    complaint_input = st.text_area(
        "Incoming Ticket Complaint Body Window:",
        placeholder="Type your customer issue here (e.g., My package arrived but it contained the wrong item...)"
    )

    if st.button("🚀 Run Policy Triage Audit"):
        if not mock_ticket_id.strip() or not complaint_input.strip():
            st.error("Validation failed: Both a valid Ticket ID reference and data body are required.")
            return

        with st.spinner("Executing sequence across support, operations, and compliance agents..."):
            payload = {
                "ticket_id": mock_ticket_id.strip(),
                "complaint_text": complaint_input.strip()
            }
            
            try:
                response = requests.post(endpoint_target, json=payload, timeout=180)
                
                if response.status_code == 200:
                    data = response.json()
                    st.success("🎯 Workflow execution pipeline finalized successfully.")
                    
                    # Layout outputs cleanly
                    st.info(f"**Associated System Metadata Tracking:** \n- Ticket ID: {data['ticket_id']}\n- System Status: {data['status']}\n- Processed Timestamp: {data['processed_at']}")
                    st.subheader("Final Audited Compliance Decision Block")
                    st.code(data['ai_audit_output'], language="text")
                else:
                    st.error(f"Backend processing failure ({response.status_code}): {response.text}")
            except requests.exceptions.RequestException as req_err:
                st.error(f"Failed to communicate with modular API endpoint gateway: {str(req_err)}")

# --- THE CRITICAL FIX ---
# This forces Streamlit to execute your component logic when the script is loaded directly!
if __name__ == "__main__":
    render_ticket_triage_component()