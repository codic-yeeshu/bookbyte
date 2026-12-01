# BookByte

Full-stack bookstore web application built with React + Vite (`client/`) and Express + MongoDB (`server/`).

## Tech Stack

- **Frontend (`client/`)**: React 19, Vite 7, React Router 7, Tailwind CSS v4, Axios
- **Backend (`server/`)**: Express 5, Mongoose 9 (MongoDB), JWT auth, bcrypt, Swagger UI (`swagger-ui-express`)

## Getting Started

Both packages use `pnpm`.

### 1. Backend (`server/`)

```bash
cd server
pnpm install
cp .env.example .env   # fill in PORT, MONGO_URI, JWT_SECRET
pnpm dev               # or pnpm start
```

### 2. Frontend (`client/`)

```bash
cd client
pnpm install
pnpm dev
```

Set `VITE_API_URL` in `client/.env` (for example `http://localhost:1001` locally or `https://bookbyte-dcfk.onrender.com` for production).

## API Documentation (Swagger UI)

All backend endpoints, request/response schemas, and interactive testing are available via Swagger UI (publicly accessible):

- **Production**: https://bookbyte-dcfk.onrender.com/api-docs
- **Local**: http://localhost:1001/api-docs
- **OpenAPI 3.0 Spec (JSON)**: `/api-docs.json` (source: [server/openapi.json](server/openapi.json))

### Testing Protected Endpoints

1. Sign in via `POST /api/auth/sign-in` to receive a JWT `token`.
2. Click **Authorize** in Swagger UI and paste the token to unlock authenticated and admin endpoints.

You can also run manual requests from VS Code using [server/api.rest](server/api.rest) with the REST Client extension.
