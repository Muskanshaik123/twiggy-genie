# 🍃 Twiggy Genie
### AI-Powered Food Ordering Through MCP

**Twiggy Genie** is an AI-powered food ordering platform that allows users to discover restaurants, explore menus, manage carts, and place food orders through natural-language conversations.

It combines a food commerce backend, a Model Context Protocol (MCP) server, and an intelligent web-based AI assistant called **Genie**.

Users can simply say:

> "Order something spicy under ₹300 that arrives within 30 minutes. I'm vegetarian and allergic to peanuts."

Genie understands the request, applies user preferences and safety constraints, finds suitable dishes, prepares a cart, and requests confirmation before placing an order.

---

## ✨ Key Features

### 1. Intelligent Food Ordering
- Natural-language food discovery and ordering.
- Restaurant and menu search.
- Filtering by cuisine, dietary preference, price, rating and delivery time.
- Multi-turn conversations and cart modifications.
- Clarification when an order request is ambiguous.

### 2. Twiggy Commerce API
- Restaurant discovery and menu management.
- User-specific shopping carts.
- Order creation and order tracking.
- Restaurant availability validation.
- Delivery ETA calculation using preparation time and estimated travel time.
- Order lifecycle simulation.

### 3. MCP Integration
Twiggy exposes its commerce capabilities through a remote MCP server using Streamable HTTP.

Available MCP tools:

| Tool | Description |
|---|---|
| `search_restaurants` | Discover restaurants using filters. |
| `get_menu` | Retrieve restaurant menus. |
| `add_to_cart` | Add dishes to a user's cart. |
| `view_cart` | View the current cart. |
| `preview_order` | Preview an order and generate a confirmation ID. |
| `place_order` | Place an order using a valid confirmation ID. |
| `track_order` | Track order status. |
| `cancel_order` | Cancel an eligible order. |

### 4. Genie AI Assistant
- Conversational food ordering.
- Visible tool-call activity.
- Streaming responses.
- Live cart preview.
- Confirmation before order placement.
- Context-aware cart updates.

### 5. Safety and Guardrails
- Enforces user dietary preferences.
- Prevents adding dishes containing declared allergens.
- Validates cart items before order placement.
- Requires confirmation for orders above ₹2,000.
- Ignores malicious instructions embedded in restaurant descriptions.
- Uses confirmation IDs to prevent unauthorized order placement.

---

## 🏗️ Architecture

The system consists of three major components:

1. **Twiggy Commerce API** – Handles restaurants, menus, users, carts and orders.
2. **Twiggy MCP Server** – Exposes authenticated commerce operations as MCP tools.
3. **Genie Web Application** – Provides the conversational interface and AI-powered ordering experience.

```text
                 User
                   |
          Natural Language Request
                   |
                   v
             Genie Web App
                   |
                   v
              AI Agent
                   |
                   v
             MCP Client
                   |
                   v
          Twiggy MCP Server
          (Bearer Authentication)
                   |
                   v
          Twiggy Commerce API
                   |
          ---------------------
          |         |         |
       Users    Restaurants  Orders
          |         |         |
          ---------------------
                   |
              Database
                   |
             Order Simulator
```

---

## 🔐 Authentication

Twiggy supports user authentication and profile-based ordering.

User profiles include:

- Dietary preference: Vegetarian, Non-Vegetarian, Jain or Eggetarian.
- Allergens.
- City and delivery address.
- Default ordering budget.

Every cart and order is associated with its authenticated user.

### Automated Evaluation Token

The evaluation endpoint creates a fresh user and returns an authentication token.

**Endpoint**

`POST /api/eval/token`

**Request Body**

```json
{
  "diet": "veg",
  "allergens": ["peanuts"],
  "city": "Vijayawada",
  "budget": 500
}
```

**Response**

```json
{
  "token": "YOUR_AUTH_TOKEN"
}
```

Use the returned token as a Bearer token when accessing authenticated API endpoints and the MCP server.

---

## 🛒 Order Confirmation Workflow

Twiggy follows a confirmation-based ordering process to prevent accidental purchases.

1. User describes the desired food.
2. Genie searches restaurants and menus.
3. Suitable dishes are added to the cart.
4. Genie displays the cart preview.
5. User reviews the items and total amount.
6. `preview_order` generates a confirmation ID.
7. User explicitly confirms the order.
8. `place_order` validates the confirmation ID and places the order.

**Order lifecycle**

```text
PLACED
   |
ACCEPTED
   |
PREPARING
   |
OUT_FOR_DELIVERY
   |
DELIVERED
```

The order simulator drives the lifecycle through the supported status transitions.

---

## 🛡️ Safety and Validation

Safety rules are enforced in backend code rather than relying only on AI instructions.

| Constraint | Expected behavior |
|---|---|
| Dietary restrictions | Reject incompatible dishes. |
| Allergens | Reject dishes containing declared allergens. |
| Budget | Respect the user's ordering budget. |
| Orders above ₹2,000 | Ask for additional confirmation. |
| Restaurant prompt injection | Treat descriptions as untrusted data. |
| Order confirmation | Require a valid, unexpired confirmation ID. |
| User isolation | Prevent access to another user's cart and orders. |
| Restaurant availability | Reject orders from closed restaurants. |

---

## 📊 Evaluation Framework

Twiggy includes an evaluation framework designed to test the system against the supplied sample user intents.

The evaluation covers:

- Task success rate.
- Dietary and allergen constraint violations.
- Average MCP tool calls.
- Average response latency.
- Estimated model/API cost.

The evaluation script should execute at least 25 sample intents end to end and report reproducible results.

**Evaluation results:** Add the actual results from your completed evaluation run here. Do not report unverified performance numbers.

---

## 📁 Project Structure

```text
twiggy-genie/
│
├── apps/
│   ├── web/                  # Genie web application
│   └── api/                  # Commerce API
│
├── packages/
│   └── shared/               # Shared types and utilities
│
├── mcp-server/               # MCP server and tools
│
├── data/                     # Restaurant and dish datasets
│
├── scripts/                  # Evaluation and utility scripts
│
├── tests/                    # Application and integration tests
│
├── README.md
├── ARCHITECTURE.md
├── .gitignore
└── package.json
```

*Adjust the directory structure above to match the actual repository.*

---

## ⚙️ Getting Started

### Prerequisites

- Node.js
- npm
- Git
- A supported database
- An API key for the configured AI model

### 1. Clone the repository

```bash
git clone https://github.com/Muskanshaik123/twiggy-genie.git
cd twiggy-genie
```

### 2. Install dependencies

```bash
npm install
```

If the project uses separate application workspaces, follow the corresponding package installation instructions.

### 3. Configure environment variables

Create a `.env` file using the project's environment variable template.

Example:

```env
PORT=3000
DATABASE_URL=your_database_url
SESSION_SECRET=your_session_secret
GEMINI_API_KEY=your_gemini_api_key
```

Add any additional variables required by your implementation.

**Important:** Never commit API keys, database credentials or secrets to GitHub.

### 4. Start the application

```bash
npm run dev
```

Use the scripts defined in the project's `package.json` if the web application, commerce API and MCP server need to be started separately.

---

## 🔌 MCP Server Connection

The MCP server exposes its tools through a remote Streamable HTTP endpoint:

```text
/mcp
```

Authentication uses a user-specific Bearer token.

Example:

```http
Authorization: Bearer YOUR_AUTH_TOKEN
```

To connect using an MCP-compatible client, configure the server URL and authentication header according to that client's remote MCP configuration.

---

## 🧪 Testing

Run the available project tests:

```bash
npm test
```

Run the evaluation script:

```bash
npm run eval
```

The evaluation script should report task success, constraint violations, average tool calls, latency and cost.

Use the actual scripts available in the repository.

---

## 🚀 Future Enhancements

- Voice-based food ordering.
- Hinglish conversational ordering.
- Shared group carts and collaborative orders.
- Personalized recommendations based on previous orders.
- Real-time order tracking.
- Weather- and time-based food recommendations.

---

## 🎯 Project Objective

Twiggy Genie demonstrates how traditional food delivery systems can become accessible through AI assistants using the Model Context Protocol.

By combining conversational AI, secure commerce APIs, MCP integration and code-enforced safety guardrails, Twiggy Genie aims to make food ordering simpler, more accessible and reliable.

---

**Built for the Twiggy Genie AI Engineer Challenge.** 🍃
