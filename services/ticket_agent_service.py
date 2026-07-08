import os
from crewai import Agent, Task, Crew
from crewai.llm import LLM

class TicketAgentService:
    @staticmethod
    def run_triage_pipeline(incoming_complaint: str) -> str:
        """
        Orchestrates an optimized multi-agent system to classify issues.
        Includes automated detection paths for standard tags and [ESCALATE_TO_HUMAN] overrides.
        """
        gemini_key = os.getenv("GEMINI_API_KEY")
        if not gemini_key:
            raise ValueError("GEMINI_API_KEY environment variable is missing.")

        # Initialize the high-performance Gemini 3.5 Flash block
        gemini_35_flash_brain = LLM(
            model="google/gemini-3.5-flash",
            api_key=gemini_key,
            temperature=0.2
        )

        # Read the policy into native Python memory for instant cross-referencing
        policy_content = ""
        if os.path.exists('company_policy.txt'):
            with open('company_policy.txt', 'r', encoding='utf-8') as f:
                policy_content = f.read()
        else:
            policy_content = "Standard return policy: Items can be returned within 30 days if damaged or incorrect."

        # --- OPTIMIZED AI AGENT CLUSTER ---
        triage_agent = Agent(
            role="Customer Support Triage Specialist",
            goal="Quickly analyze the incoming complaint, extract core facts, and assess user sentiment.",
            backstory="You are a sharp customer service assistant trained to spot system failures and high-frustration escalations.",
            llm=gemini_35_flash_brain,
            verbose=False,
            allow_delegation=False
        )

        logistics_agent = Agent(
            role="E-commerce Logistics and Compliance Specialist",
            goal="Match the issue against company policies and assign a definitive operational tag or escalate.",
            backstory="You handle strict rule compliance. If an issue is ambiguous, highly hostile, or falls outside standard policy definitions, you immediately pass it to human management.",
            llm=gemini_35_flash_brain,
            verbose=False,
            allow_delegation=False
        )

        # --- COMPACT TWO-PASS WORKFLOW ---
        task1 = Task(
            description=f"""Analyze this customer complaint: "{incoming_complaint}"
            Cross-reference it with our company policy regulations:
            {policy_content}
            Determine if the complaint is valid, or if the customer tone indicates severe frustration, legal threats, or a systemic tracking failure.""",
            expected_output="A concise summary of the issue validity and customer state.",
            agent=triage_agent
        )

        task2 = Task(
            description="""Based on the triage summary, assign exactly ONE of these action tags:
            - [DAMAGE_DETECTED]: For explicitly broken or shattered items.
            - [RETURN_LABEL_GENERATED]: For standard returns within policy.
            - [EXCHANGE_PROCESSED]: For incorrect warehouse item swaps.
            - [REJECTED_BY_POLICY]: For obvious policy violations (e.g., trying to return used items past 30 days).
            - [ESCALATE_TO_HUMAN]: Use this if the customer is extremely angry, threatens legal action, demands a manager, or if the issue is highly ambiguous and cannot be confidently handled by the rules.
            
            Provide the final tag followed by a short 2-sentence explanation for the decision.""",
            expected_output="The final tag along with a brief operational explanation.",
            agent=logistics_agent
        )

        # Assemble the sequential execution crew
        crew = Crew(
            agents=[triage_agent, logistics_agent],
            tasks=[task1, task2],
            verbose=False
        )

        # Kickoff the pipeline
        result = crew.kickoff()
        return str(result)