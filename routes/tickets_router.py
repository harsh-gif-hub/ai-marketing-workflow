from fastapi import APIRouter, HTTPException, status, FastAPI
from pydantic import BaseModel, Field
from bson import ObjectId
from typing import Optional
from datetime import datetime
from starlette.concurrency import run_in_threadpool  # <-- CRITICAL IMPORT FOR THREAD POOLING
from services.ticket_agent_service import TicketAgentService

app = FastAPI(title="E-commerce Tickets Workflow Gateway")

router = APIRouter(
    prefix="/api/v1/tickets",
    tags=["Tickets Workflow Automation"]
)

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
    safely offloading the synchronous CrewAI lifecycle to an isolated thread pool channel.
    """
    if not ObjectId.is_valid(payload.ticket_id):
        raise HTTPException(status_code=400, detail="Invalid ticket_id: Must match standard ObjectId format.")
        
    try:
        # --- THE FIX: Offload blocking synchronous CrewAI execution from the active async loop ---
        raw_result = await run_in_threadpool(
            TicketAgentService.run_triage_pipeline, 
            payload.complaint_text
        )
        
        return TicketTriageResponse(
            ticket_id=payload.ticket_id,
            status="AUTOMATED_PROCESSING_COMPLETE",
            processed_at=datetime.utcnow().isoformat(),
            ai_audit_output=raw_result
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Agent workflow pipeline halted: {str(e)}")

app.include_router(router)