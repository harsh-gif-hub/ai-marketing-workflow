import os
import uvicorn
from fastapi import APIRouter, HTTPException, status, FastAPI
from pydantic import BaseModel, Field
from bson import ObjectId
from typing import Optional
from datetime import datetime
from starlette.concurrency import run_in_threadpool  # <-- CRITICAL IMPORT FOR THREAD POOLING
from pymongo import MongoClient  # <-- Added for database synchronization
from services.ticket_agent_service import TicketAgentService

if __name__ == "__main__":
    # Render passes the port dynamically as an environment variable. 
    # Fallback to 8000 for local development.
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run("routes.tickets_router:app", host="0.0.0.0", port=port, reload=True)
app = FastAPI(title="E-commerce Tickets Workflow Gateway")

router = APIRouter(
    prefix="/api/v1/tickets",
    tags=["Tickets Workflow Automation"]
)

# Initialize MongoDB Connection (using standard project MONGODB_URI)
MONGODB_URI = os.getenv("MONGODB_URI", "mongodb://127.0.0.1:27017/ai-marketing-workflow")
db_client = MongoClient(MONGODB_URI)

# Extract database name from connection string if present (default to 'ai-marketing-workflow')
db_name = "ai-marketing-workflow"
if "/" in MONGODB_URI.split("://")[-1]:
    db_name = MONGODB_URI.split("/")[-1].split("?")[0] or "ai-marketing-workflow"

db = db_client[db_name]

class TicketTriageRequest(BaseModel):
    ticket_id: str = Field(..., description="ObjectId reference string to the shared tickets collection")
    complaint_text: str = Field(..., description="Raw incoming customer issue statement")

class TicketTriageResponse(BaseModel):
    ticket_id: str
    status: str
    processed_at: str
    ai_audit_output: str

@router.get("/smoke-test", status_code=status.HTTP_200_OK)
async def smoke_test():
    return {"status": "healthy", "workflow": "tickets_triage_automation"}

@router.post("/triage", response_model=TicketTriageResponse, status_code=status.HTTP_200_OK)
async def process_ticket_triage(payload: TicketTriageRequest):
    """
    Receives an incoming ticket reference, runs the Agentic workflow pipeline,
    safely offloading the synchronous CrewAI lifecycle to an isolated thread pool channel,
    and updates the database transaction records natively.
    """
    if not ObjectId.is_valid(payload.ticket_id):
        raise HTTPException(status_code=400, detail="Invalid ticket_id: Must match standard ObjectId format.")
        
    try:
        # 1. Check if the target ticket exists in MongoDB before running the heavy AI models
        ticket_oid = ObjectId(payload.ticket_id)
        existing_ticket = db.tickets.find_one({"_id": ticket_oid})
        if not existing_ticket:
            raise HTTPException(status_code=404, detail=f"Ticket document not found in system storage: {payload.ticket_id}")

        # 2. Offload blocking synchronous CrewAI execution from the active async loop
        raw_result = await run_in_threadpool(
            TicketAgentService.run_triage_pipeline, 
            payload.complaint_text
        )
        
        processed_timestamp = datetime.utcnow().isoformat()
        ai_output_string = str(raw_result)

        # 3. Synchronize with MongoDB: Persist state changes into the tickets collection
        db.tickets.update_one(
            {"_id": ticket_oid},
            {
                "$set": {
                    "status": "AUTOMATED_PROCESSING_COMPLETE",
                    "updated_at": datetime.utcnow(),
                    "ai_logs": {
                        "processed_at": processed_timestamp,
                        "audit_summary": ai_output_string,
                        "model_used": "google/gemini-3.5-flash"
                    }
                }
            }
        )
        
        return TicketTriageResponse(
            ticket_id=payload.ticket_id,
            status="AUTOMATED_PROCESSING_COMPLETE",
            processed_at=processed_timestamp,
            ai_audit_output=ai_output_string
        )
    except HTTPException as http_err:
        raise http_err
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Agent workflow pipeline halted: {str(e)}")

app.include_router(router)