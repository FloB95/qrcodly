<p align="center">
  <a href="https://www.qrcodly.de">
    <img src="apps/frontend/public/og/en.jpg" alt="QRcodly – free, open-source QR code generator with dashboard, short links and analytics" width="100%">
  </a>
</p>

# QRcodly

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.11-green)](https://nodejs.org/)
[![pnpm](https://img.shields.io/badge/pnpm-%3E%3D11.13-orange)](https://pnpm.io/)

**QRcodly** is a free, open-source QR code generator and URL shortener. Create static and dynamic QR codes in your own design, manage them in one dashboard and see how often they are scanned.

[Website](https://www.qrcodly.de) · [Documentation](https://www.qrcodly.de/docs) · [API reference](https://www.qrcodly.de/docs/api) · [Changelog](https://www.qrcodly.de/docs/changelogs)

## Features

- **13 content types** — URL, text, Wi-Fi, vCard, email, phone, SMS, WhatsApp, location, calendar event, SEPA payment (EPC/GiroCode), PDF and product pages
- **Static and dynamic QR codes** — change where a printed code leads at any time, without reprinting
- **Your own design** — colors and gradients, dot and corner styles, logos and reusable templates
- **Export** — PNG, JPEG, WebP and SVG
- **URL shortener** — short links with click statistics and readable aliases
- **Analytics** — scans and clicks over time, by country, device, browser and operating system
- **Hosted pages** — PDF pages and product pages, e.g. digital operating manuals for the EU Machinery Regulation
- **Custom domains** — serve short links and QR codes from your own domain
- **Bulk creation** — create many QR codes at once from a CSV file
- **REST API and MCP server** — automate everything with API keys or connect AI agents
- **9 languages** — EN, DE, ES, FR, IT, NL, PL, PT, RU

Detailed analytics, custom domains, aliases, hosted pages, larger bulk imports and the API are part of the Pro plan on [qrcodly.de](https://www.qrcodly.de/plans).

## Screenshots

<p>
  <img src="apps/frontend/public/screenshots/en/dashboard.jpg" alt="QR code dashboard with tags, scan counts and dynamic codes" width="49%">
  <img src="apps/frontend/public/screenshots/en/generator.jpg" alt="QR code generator with content types and live preview" width="49%">
  <img src="apps/frontend/public/screenshots/en/analytics.jpg" alt="Scan analytics over time and by device" width="49%">
  <img src="apps/frontend/public/screenshots/en/short-links.jpg" alt="Short links with destinations and click counts" width="49%">
</p>

More in [`apps/frontend/public/screenshots`](apps/frontend/public/screenshots) (English and German).

## Integrations

| Integration           | Get it                                                                                                |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| Chrome extension      | [Chrome Web Store](https://chromewebstore.google.com/detail/qrcodly/pagnaengchnbgecnappokojmdnagefpd) |
| Figma plugin          | [Figma Community](https://www.figma.com/community/plugin/1695759428910776258/qrcodly)                 |
| Adobe InDesign plugin | [Adobe Exchange](https://exchange.adobe.com/apps/cc/7b62450e)                                         |
| MCP server            | `https://mcp.qrcodly.de/mcp` — [setup guide](https://www.qrcodly.de/docs/guides/mcp-server)           |

## Monorepo Structure

```
qrcodly/
├── apps/
│   ├── backend/               # Fastify REST API
│   ├── frontend/              # Next.js web app, landing pages and docs
│   ├── browser-extension/     # Chrome extension (Vite)
│   ├── desktop/               # Electron desktop app
│   ├── mcp-server/            # Remote MCP server for AI agents
│   ├── custom-domain-worker/  # Cloudflare Worker for customer domains
│   └── integrations/
│       ├── figma/             # Figma plugin
│       └── indesign/          # Adobe InDesign plugin
├── packages/
│   ├── shared/                # Zod schemas, DTOs and shared utilities
│   ├── db/                    # Drizzle table definitions
│   ├── eslint-config/         # Shared ESLint configuration
│   └── typescript-config/     # Shared TypeScript configuration
└── docker-compose.yaml        # Local development services
```

See per-app READMEs for architecture details:
[Backend](apps/backend/README.md) ·
[Frontend](apps/frontend/README.md) ·
[Browser Extension](apps/browser-extension/README.md) ·
[MCP Server](apps/mcp-server/README.md) ·
[Custom Domain Worker](apps/custom-domain-worker/README.md) ·
[Shared Package](packages/shared/README.md)

## Tech Stack

| Layer          | Technologies                                                                            |
| -------------- | --------------------------------------------------------------------------------------- |
| **Frontend**   | Next.js, React, TypeScript, Tailwind CSS, shadcn/ui, Zustand, TanStack Query, next-intl |
| **Backend**    | Fastify, TypeScript, Drizzle ORM, tsyringe (DI), Zod, Nodemailer, Handlebars            |
| **Database**   | MySQL, Redis                                                                            |
| **Storage**    | S3 / MinIO                                                                              |
| **Edge**       | Cloudflare (custom domains)                                                             |
| **Auth**       | Clerk                                                                                   |
| **Billing**    | Stripe                                                                                  |
| **Analytics**  | Umami, PostHog                                                                          |
| **Monitoring** | Axiom, Sentry                                                                           |

## Prerequisites

- [Node.js](https://nodejs.org/) >= 22.11
- [pnpm](https://pnpm.io/) >= 11.13
- [Docker](https://www.docker.com/) (for local development services)

## Quick Start

```bash
# 1. Clone the repository
git clone https://github.com/FloB95/qrcodly.git
cd qrcodly

# 2. Install dependencies and build the shared packages
pnpm install
pnpm run build:shared-packages

# 3. Start local services (MySQL, Redis, MinIO, Umami, Listmonk)
docker-compose up -d

# 4. Set up environment variables
cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env
# Edit both .env files with your configuration (Clerk keys, etc.)

# 5. Start development servers
pnpm run start:dev
# Backend API → http://localhost:5001
# Frontend   → http://localhost:3000
```

## Available Scripts

| Script                           | Description                                    |
| -------------------------------- | ---------------------------------------------- |
| `pnpm run start:dev`             | Start backend and frontend in development mode |
| `pnpm run backend:dev`           | Start backend only (runs migrations first)     |
| `pnpm run frontend:dev`          | Start frontend only                            |
| `pnpm run mcp-server:dev`        | Start the MCP server                           |
| `pnpm run desktop:dev`           | Start the desktop app                          |
| `pnpm run build`                 | Build all apps                                 |
| `pnpm run build:shared-packages` | Build the shared and db packages               |
| `pnpm run lint`                  | Lint all workspaces                            |
| `pnpm run format`                | Format all files with Prettier                 |
| `pnpm run clean`                 | Clean build artifacts across all apps          |

## Local Services (Docker Compose)

| Service         | Port                       | Details                                           |
| --------------- | -------------------------- | ------------------------------------------------- |
| MySQL           | 3306                       | Credentials: `root` / `root`, database: `qrcodly` |
| Redis           | 6379                       | —                                                 |
| MinIO (S3)      | 9000 (API), 9001 (Console) | Credentials: `minio` / `testtest`                 |
| phpMyAdmin      | 8081                       | —                                                 |
| Umami Analytics | 3001                       | —                                                 |
| Listmonk        | 9002                       | Newsletter                                        |

## Contributing

Contributions are welcome! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines and setup instructions.

## License

This project is licensed under the [MIT License](LICENSE).
