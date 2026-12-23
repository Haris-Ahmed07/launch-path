<div align="center">

<img src="docs/logo.svg" width="88" alt="Launch Path logo" />

# Launch Path

**Turn your resume and a job post into a cover letter, a learning plan and interview prep.**

[![License: MIT](https://img.shields.io/badge/license-MIT-4f46e5.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-14-000000?logo=nextdotjs)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Gemini](https://img.shields.io/badge/Google-Gemini-8e75b2?logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![Live demo](https://img.shields.io/badge/demo-launch--path.vercel.app-22c55e)](https://launch-path.vercel.app)

[Live demo](https://launch-path.vercel.app) · [Features](#features) · [Screenshots](#screenshots) · [Quick start](#quick-start) · [Configuration](#configuration)

</div>

Launch Path reads your resume (PDF) and the job you want, then writes what you need to apply. You get a cover letter signed with your own name, a week-by-week plan to close your skill gaps, an honest resume review and interview questions for that role. Everything fits on one screen, in light or dark mode.

<p align="center">
  <img src="docs/screenshots/desktop-light-1-home.png" alt="Launch Path home page" width="900" />
</p>

## Features

**Cover letter**
- Written for the specific job, 200–300 words, in plain language.
- Signed with the name from your resume. Copy it or download it as a PDF.

**Learning roadmap**
- Week-based phases with clear steps and one small project to build in each.
- Ends with a short checklist that tells you when you are ready to apply.

**Resume analysis**
- A match score, the skills you are missing and concrete improvements.
- Study notes and YouTube search links for each gap.

**Interview prep**
- Questions grouped by type, based on your resume and the job.
- Mark questions as reviewed and track your progress.

**Easy to use**
- One-screen form with inline errors and a step progress bar.
- Keyboard navigation between result sections.
- Light and dark themes, works on phones.
- Bring your own Gemini key if the shared key is busy.

## Screenshots

| Cover letter | Roadmap |
| --- | --- |
| ![Cover letter](docs/screenshots/desktop-light-4-results-cover.png) | ![Roadmap](docs/screenshots/desktop-dark-5-results-roadmap.png) |
| **Resume analysis** | **Interview prep** |
| ![Analysis](docs/screenshots/desktop-light-6-results-analysis.png) | ![Interview](docs/screenshots/desktop-dark-7-results-interview.png) |
| **Form (dark)** | **Mobile** |
| ![Form](docs/screenshots/desktop-dark-2-form-filled.png) | <img src="docs/screenshots/mobile-light-4-results-cover.png" alt="Mobile cover letter" width="200" /> <img src="docs/screenshots/mobile-dark-5-results-roadmap.png" alt="Mobile roadmap" width="200" /> |

The screenshots use a test resume and a sample job post.

## Quick start

You need Node.js 18 or later and a free [Gemini API key](https://aistudio.google.com/apikey).

1. Clone the repo:
   ```bash
   git clone https://github.com/Haris-Ahmed07/launch-path.git
   cd launch-path
   ```
2. Install the dependencies:
   ```bash
   npm install
   ```
3. Create `.env.local` in the project root:
   ```env
   GOOGLE_API_KEY=your_gemini_api_key
   ```
4. Start the dev server:
   ```bash
   npm run dev
   ```
5. Open [http://localhost:3000](http://localhost:3000).

## Usage

1. Enter the job title and paste the job description.
2. Upload your resume as a PDF.
3. Optional: add extra details, such as your timeline or focus areas.
4. Click **Generate Career Assistance** and wait about 10–20 seconds.
5. Move between the four result sections with the side menu or the arrow keys.

## Configuration

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GOOGLE_API_KEY` | Yes | – | Gemini API key, used only on the server. |
| `GEMINI_MODEL` | No | `gemini-flash-lite-latest` | Main model. |
| `GEMINI_FALLBACK_MODEL` | No | `gemini-3.5-flash-lite` | Used when the main model is busy (503). |

## Security

- The Gemini key stays on the server. The browser never sees it.
- A visitor's own key stays in their browser's local storage. It goes only to this app's API, in the `x-api-key` header.
- Resumes are read in memory and are not stored.

## Tech stack

- **Framework:** Next.js 14 (App Router), React 18, TypeScript
- **Styling:** Tailwind CSS, Radix UI, lucide-react, next-themes
- **AI:** Google Gemini via `@google/generative-ai` (JSON mode, retry on 503)
- **PDF:** `unpdf` to read resumes; jsPDF and html2canvas to export
- **Forms:** React Hook Form with Zod

## Project structure

```
launch-path/
├── app/
│   ├── api/analyze/route.ts   # Reads the PDF and calls Gemini
│   ├── components/            # Form, results, header, footer, key modal
│   ├── globals.css            # Theme tokens (light and dark)
│   ├── layout.tsx
│   └── page.tsx
├── components/ui/             # Shared UI parts
├── lib/apiKeyManager.ts       # Visitor key in local storage
├── docs/                      # Logo and screenshots
└── tailwind.config.ts
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Build for production |
| `npm start` | Run the production build |

## Contributing

1. Fork the repo and create a branch: `git checkout -b feat/your-change`.
2. Make your change and run `npm run build`.
3. Commit with a [Conventional Commits](https://www.conventionalcommits.org/) message.
4. Open a pull request that explains what changed and why.

## License

MIT © Haris Ahmed. See [LICENSE](LICENSE).
