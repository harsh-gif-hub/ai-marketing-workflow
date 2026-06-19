# Autonomous Commerce Operating System (MERN + FastAPI + CrewAI + Ollama)

Welcome to the **Autonomous Commerce Operating System** codebase. This project integrates multiple commerce workflows (Storefront, Inventory, Procurement Forecasting, Vendor Negotiation, Ticket Triage, and AI Campaign Marketing) under a single consolidated React dashboard console.

---

## 📌 1. System Architecture & Ports

The system consists of five active workflows powered by a multi-service stack:

```
                  +-----------------------------------+
                  |      React Frontend (Vite)        |
                  |          Port: 5173               |
                  +-------+-------------------+-------+
                          |                   |
               (Express APIs) |                   | (FastAPI Gateway)
                          v                   v
            +-------------+-------+   +-------+-------------+
            |    Node/Express     |   |    Python FastAPI   |
            |     Port: 5050      |   |      Port: 8000     |
            +-------------+-------+   +-------+-------------+
                          |                   |
                  (Mongoose) \               / (PyMongo)
                              v             v
                        +---------------------+
                        |    MongoDB Server   |
                        |     Port: 27017     |
                        +---------------------+
                                   ^
                                   | (AI Prompts)
                        +----------+----------+
                        |     Ollama LLM      |
                        |     Port: 11434     |
                        +---------------------+
```

### Port Mapping Summary
*   **React client (Vite)**: `http://localhost:5173`
*   **Node/Express server**: `http://localhost:5050`
*   **FastAPI server**: `http://localhost:8000`
*   **MongoDB**: `mongodb://127.0.0.1:27017/ai-marketing-workflow`
*   **Ollama**: `http://localhost:11434` (Model: `llama3.2:3b`)

---

## 📋 2. Installation & Prerequisites

Ensure the following environments are installed on your system:
*   **Node.js** (v18.0.0 or higher)
*   **Python** (v3.9.0 or higher)
*   **MongoDB Community Edition** (v6.0+)
*   **Ollama**

### Step A: Clone the Codebase
Make sure you are on the `main` branch:
```bash
git clone <repository_url>
cd ai-marketing-workflow
git checkout main
```

### Step B: Install Node.js Backend Dependencies
Run the install command in the root folder:
```bash
npm install
```

### Step C: Install Frontend Client Dependencies
Run the install command inside the `client` folder:
```bash
cd client
npm install
cd ..
```

### Step D: Set Up Python Virtual Environment
Configure the Python environment for the customer support ticket triage service:
```bash
# Create the virtual environment
python3 -m venv .venv

# Activate the virtual environment
# Mac/Linux:
source .venv/bin/activate
# Windows (cmd):
# .venv\Scripts\activate
# Windows (PowerShell):
# .venv\Scripts\Activate.ps1

# Install requirements
pip install -r requirements.txt
```

---

## ⚙️ 3. Environment Configurations

Create a `.env` file in the project **root** directory:
```bash
touch .env
```

Paste the following variables:
```env
# MongoDB Connection URI (runs on default port 27017)
MONGODB_URI=mongodb://127.0.0.1:27017/ai-marketing-workflow

# Express server port configuration
PORT=5050

# Ollama local settings (for AI campaign copy generation)
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2:3b
```

---

## 💾 4. Database Initialization & Seeding

Before launching the servers, you must seed the local MongoDB database with default records (storefront items, warehouses, current mock campaign lists, and support tickets).

Ensure your **MongoDB local service** is running, then run these scripts in your root directory:

```bash
# 1. Seed Storefront Products (Workflow 2)
npm run seed:storefront

# 2. Seed Warehouse Stock & Procurement Data (Workflow 3)
npm run seed:inventory

# 3. Seed Users and Demo Marketing Campaigns (Workflow 6)
npm run seed
```

---

## 🚦 5. Startup Sequence & Commands

To launch the full stack, you must start the services in the following order. Open a separate terminal shell for each command:

### 1. Start Ollama and Download Model
Ensure Ollama is running on your system, then open a terminal and run:
```bash
ollama pull llama3.2:3b
```

### 2. Start the Express Backend Server (Port `5050`)
Go to the root directory and start the Node/Express backend:
```bash
npm run dev
```
*   **Verification**: Open `http://localhost:5050/api/health` in your browser. You should receive `{"status":"ok","service":"ai-marketing-workflow"}`.

### 3. Start the FastAPI Ticket Triage Microservice (Port `8000`)
Open a terminal, activate your virtual environment, and start the FastAPI service:
```bash
source .venv/bin/activate
python3 -m uvicorn routes.tickets_router:app --host 127.0.0.1 --port 8000 --reload
```
*   **Verification**: Open `http://localhost:8000/api/v1/tickets/smoke-test` in your browser. You should receive `{"status":"healthy","workflow":"tickets_triage_automation"}`.

### 4. Start the React Frontend Dashboard (Port `5173`)
Go to the root directory and start the Vite development server:
```bash
npm run dev:client
```
*   **Verification**: Navigate to `http://localhost:5173` in your browser. The console dashboard should display.

---

## 🧪 6. Testing Workflows (Manual Demo Plan)

Once all servers are running, follow this sequence on the browser dashboard (`http://localhost:5173`) to verify each workflow:

### 🛒 Workflow 2: Storefront Checkout
1.  Locate the **E-Commerce Storefront** dashboard panel.
2.  Click **Add to Cart** on one of the mock items (e.g., *Coffee Mug*).
3.  Click **Checkout** in the cart.
4.  The system will dynamically verify inventory allocation and complete the transaction. Note down the returned **User ID** and **Order ID** for later.

### 📊 Workflow 3: Procurement & Shortage Prediction
1.  View the **Procurement Control Panel**.
2.  Inspect the shortage predictions generated by the local AI engine.
3.  Click **Run Inventory Forecast** to run mathematics calculations and update the forecasted warehouse order amounts.

### 🤝 Workflow 4: Vendor Negotiation Hub
1.  Scroll to the **Vendor Negotiation Console**.
2.  View bids submitted by mock vendors.
3.  Review the AI evaluation showing recommendations based on unit costs, logistics speed, and vendor reputation metrics.

### 📋 Workflow 5: Customer Support Triage
1.  Go to the **Customer Ticket Triage Console**.
2.  Copy a Ticket ID (e.g., the default ID `64b9f1a2e4b0d3a5f6e7c8b9` or query one from MongoDB).
3.  Enter a complaint description (e.g., *"The item arrived broken, I want a refund."*).
4.  Click **Run Agentic Triage**. The FastAPI service will trigger a CrewAI agentic pipeline to audit company refund policies, classify the ticket, write audit logs, and save the updated status directly to MongoDB.

### ✉️ Workflow 6: AI Marketing Campaign Generator
1.  Go to the **Campaign Generator** card.
2.  Paste the **User ID** and **Order ID** from your Checkout test (Step 2) into the Cross-Sell panel.
3.  Click **Generate Campaign**. The Express backend will consult the local Ollama LLM and auto-write a personalized marketing email.
4.  Scroll to the **Marketing Dashboard** to view your new email in the `Draft` queue.
5.  Click **Approve & Send** to change its status to `Sent`.

---

## ⚠️ 7. Troubleshooting

*   **MongoDB Connection Error**: Verify `mongod` is active. If you are using a customized MongoDB port or Docker container, edit `MONGODB_URI` in the `.env` file.
*   **Ollama 404/Connection Refused**: Verify that the Ollama application is active in your status bar, and that `ollama pull llama3.2:3b` has completed downloading the weights.
*   **FastAPI Import Errors**: Ensure you have activated the virtual environment (`source .venv/bin/activate`) before running `pip install -r requirements.txt` and starting uvicorn.
