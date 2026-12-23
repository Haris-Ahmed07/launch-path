'use client';

import { useState } from "react";
import UploadForm from "./components/UploadForm";
import ResultsDisplay, { type ResultData } from "./components/ResultsDisplay";
import { Header } from "./components/header";

const SAMPLE_SCORE = 82;

function ResultPreview() {
  return (
    <div aria-hidden="true" className="rounded-lg border border-border bg-card p-4 text-left">
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] font-medium text-muted-foreground">Match score</span>
        <span className="text-xl font-semibold tracking-[-0.02em] text-brand-text">
          {SAMPLE_SCORE} <span className="text-sm font-normal text-muted-foreground">/ 100</span>
        </span>
      </div>
      <div className="mt-2 h-1 rounded-full bg-muted">
        <div className="h-1 rounded-full bg-brand" style={{ width: `${SAMPLE_SCORE}%` }} />
      </div>
      <ul className="mt-4 flex flex-wrap gap-2 text-xs">
        <li className="rounded-md border border-emerald-600/30 bg-emerald-500/10 px-2 py-1 text-emerald-800 dark:text-emerald-300">Matched: React</li>
        <li className="rounded-md border border-emerald-600/30 bg-emerald-500/10 px-2 py-1 text-emerald-800 dark:text-emerald-300">Matched: TypeScript</li>
        <li className="rounded-md border border-amber-600/40 bg-amber-500/10 px-2 py-1 text-amber-900 dark:text-amber-300">Missing: PostgreSQL</li>
      </ul>
      <div className="mt-4 border-t border-border pt-3 [mask-image:linear-gradient(to_bottom,#000_35%,transparent)]">
        <p className="text-[13px] font-medium text-muted-foreground">Cover letter</p>
        <p className="mt-1 text-sm leading-relaxed">
          Dear Hiring Manager, I am applying for the Full Stack Developer role. Over three years I have built React and Node.js products used by thousands of people, and I cut dashboard load time by 40 percent.
        </p>
      </div>
    </div>
  );
}

export default function HomePage() {
  const [result, setResult] = useState<ResultData | null>(null);

  return (
    <div className="relative flex flex-1 flex-col bg-background">
      {!result && (
        <>
          <div aria-hidden="true" className="bg-dots pointer-events-none absolute inset-0" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-brand/[0.06] [mask-image:linear-gradient(to_bottom,#000,transparent)]" />
        </>
      )}
      <Header />
      <div
        className={`relative mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:py-4 ${
          result ? "lg:h-[calc(100dvh-108px)] lg:flex-none" : ""
        }`}
      >
        {!result ? (
          <div className="grid gap-6 lg:h-[calc(100dvh-108px-2rem)] lg:grid-cols-[1fr_1.05fr] lg:grid-rows-1 lg:items-stretch lg:gap-8">
            <section
              aria-labelledby="page-title"
              className="order-2 flex flex-col justify-center lg:order-1 lg:pr-4"
            >
              <div className="mb-8">
                <h1 id="page-title" className="text-4xl font-semibold tracking-[-0.02em] lg:text-[40px] lg:leading-tight">
                  Launch Path
                </h1>
                <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted-foreground">
                  Paste a job post, upload your resume, and get a cover letter, a skills gap report and interview questions for that role.
                </p>
              </div>
              <ResultPreview />
              <p className="mt-4 text-[13px] text-muted-foreground">
                Cover letter · Roadmap · Resume score · Interview questions
              </p>
            </section>

            <section
              aria-label="Upload form"
              className="order-1 min-h-0 w-full lg:order-2 lg:flex lg:flex-col"
            >
              <UploadForm onSuccess={setResult} />
            </section>
          </div>
        ) : (
          <ResultsDisplay data={result} onBack={() => setResult(null)} />
        )}
      </div>
    </div>
  );
}
