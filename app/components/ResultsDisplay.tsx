'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { 
  FileText, 
  BookOpen, 
  Download,
  ArrowLeft,
  Copy,
  Check,
  Briefcase,
  Loader2,
  Code2,
  LayoutGrid,
  MessageSquare,
  Target,
  Users
} from "lucide-react";
import { ReactNode, useEffect, useRef, useState, type KeyboardEvent } from "react";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

type MarkdownComponent = React.ComponentType<{
  children?: ReactNode;
  [key: string]: any;
}>;

interface YouTubeLink {
  title: string;
  url: string;
}

interface InterviewQuestions {
  technical_questions: string[];
  behavioral_questions: string[];
  system_design_questions: string[];
  job_specific_questions: string[];
}

interface ResumeAnalysis {
  missing_skills: string[];
  areas_for_improvement: string[];
  score: number;
  feedback: string;
}

export interface ResultData {
  cover_letter: string;
  learning_roadmap: string;
  study_notes: string;
  youtube_links: YouTubeLink[];
  jobTitle?: string;
  resume_analysis?: ResumeAnalysis;
  interview_questions?: InterviewQuestions;
}

interface ResultsDisplayProps {
  data: ResultData;
  onBack?: () => void;
}

type TabId = "cover" | "roadmap" | "analysis" | "interview";

const FEEDBACK_MS = 2000;
const SCORE_STRONG = 75;
const SCORE_MODERATE = 50;
const READING_WIDTH = "max-w-[70ch]";

interface CopyDownloadProps {
  copied?: boolean;
  downloaded: boolean;
  busy?: boolean;
  onCopy?: () => void;
  onDownload: () => void;
  downloadLabel: string;
}

function ActionButtons({ copied, downloaded, busy, onCopy, onDownload, downloadLabel }: CopyDownloadProps) {
  return (
    <div className="flex flex-shrink-0 gap-2" data-pdf-ignore>
      {onCopy && (
        <Button variant="outline" size="sm" onClick={onCopy} className="h-11 cursor-pointer gap-2">
          {copied ? <Check className="h-4 w-4 text-green-700 dark:text-green-400" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
          {copied ? "Copied" : "Copy"}
        </Button>
      )}
      <Button variant="outline" size="sm" onClick={onDownload} disabled={busy} className="h-11 cursor-pointer gap-2" aria-label={downloadLabel}>
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : downloaded ? (
          <Check className="h-4 w-4 text-green-700 dark:text-green-400" aria-hidden="true" />
        ) : (
          <Download className="h-4 w-4" aria-hidden="true" />
        )}
        {busy ? "Preparing" : downloaded ? "Downloaded" : "Download"}
      </Button>
    </div>
  );
}

function ScoreGauge({ score }: { score: number }) {
  const value = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const label = value >= SCORE_STRONG ? "Strong match" : value >= SCORE_MODERATE ? "Moderate match" : "Needs work";
  const tone = { label, text: "text-brand-text", stroke: "stroke-[hsl(var(--brand))]" };

  return (
    <div className="flex flex-col items-center gap-1" role="img" aria-label={`Match score ${value} percent. ${tone.label}.`}>
      <div className="relative h-28 w-28">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r={radius} fill="none" strokeWidth="8" className="stroke-muted" />
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - value / 100)}
            className={cn("transition-all duration-200", tone.stroke)}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={cn("text-3xl font-bold leading-none", tone.text)}>{value}%</span>
          <span className="mt-1 text-xs text-muted-foreground">Match</span>
        </div>
      </div>
      <span className="text-sm font-medium">{tone.label}</span>
    </div>
  );
}

export default function ResultsDisplay({ data, onBack }: ResultsDisplayProps) {
  const [activeTab, setActiveTab] = useState<TabId>("cover");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadedKey, setDownloadedKey] = useState<string | null>(null);
  const [pdfBusyKey, setPdfBusyKey] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Move the reader to the top of the new page and announce it
  useEffect(() => {
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const tabs = [
    { id: "cover" as const, label: "Cover Letter" },
    { id: "roadmap" as const, label: "Learning Roadmap" },
    ...(data.resume_analysis ? [{ id: "analysis" as const, label: "Resume Analysis" }] : []),
    ...(data.interview_questions ? [{ id: "interview" as const, label: "Interview Prep" }] : []),
  ];

  const flash = (setter: (key: string | null) => void, key: string) => {
    setter(key);
    setTimeout(() => setter(null), FEEDBACK_MS);
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash(setCopiedKey, key);
    } catch (error) {
      console.error('Error copying text:', error);
    }
  };

  const downloadText = (key: string, content: string, filename: string) => {
    handleDownload(content, filename);
    flash(setDownloadedKey, key);
  };

  const downloadPdf = async (key: string, content: string, title: string) => {
    setPdfBusyKey(key);
    await handleDownloadPdf(content, title);
    setPdfBusyKey(null);
    flash(setDownloadedKey, key);
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const offset = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!offset) return;
    e.preventDefault();
    const next = tabs[(index + offset + tabs.length) % tabs.length];
    setActiveTab(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };
  const handleDownload = (content: string, filename: string, asPdf = false) => {
    if (asPdf) {
      // For PDF download, we'll handle it in the handleDownloadPdf function
      return;
    }
    
    // For regular text download
    const element = document.createElement("a");
    const file = new Blob([content], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = filename;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const handleDownloadPdf = async (content: string, title: string) => {
    try {
      // Dynamically import required libraries
      const jsPDF = (await import('jspdf')).default;
      const html2canvas = (await import('html2canvas')).default;
      
      // Find the parent card that contains the content we want to capture
      let cardElement: HTMLElement | null = null;
      
      // Find the card based on the title
      const cards = document.querySelectorAll('[data-card-type]');
      cards.forEach(card => {
        const cardTitle = card.querySelector('h2')?.textContent?.toLowerCase();
        if (cardTitle && title.toLowerCase().includes(cardTitle.replace(/\s+/g, ''))) {
          cardElement = card as HTMLElement;
        }
      });
      
      if (!cardElement) {
        // Fallback to finding by content type if direct match fails
        const contentTypes = ['cover', 'roadmap', 'notes'];
        const type = contentTypes.find(t => title.toLowerCase().includes(t));
        if (type) {
          cardElement = document.querySelector(`[data-card-type="${type}"]`) as HTMLElement;
        }
      }
      
      if (!cardElement) {
        throw new Error('Could not find the content to export');
      }
      
      // Create a clone of the card to avoid affecting the original
      const cardClone = cardElement.cloneNode(true) as HTMLElement;
      
      // Remove buttons and other interactive elements from the clone
      const elementsToRemove = cardClone.querySelectorAll('button, .hidden, [data-pdf-ignore]');
      elementsToRemove.forEach(el => el.remove());
      
      // Set styles for the clone - minimal padding for PDF
      cardClone.style.width = '210mm';
      cardClone.style.padding = '3mm 5mm';
      cardClone.style.backgroundColor = 'white';
      cardClone.style.boxSizing = 'border-box';
      cardClone.style.margin = '0';
      
      // Add a class for PDF-specific styles
      cardClone.classList.add('pdf-export');
      
      // Apply PDF-specific styles - ensure light mode and proper colors
      const style = document.createElement('style');
      style.textContent = `
        /* Force light mode and ensure text is visible */
        .pdf-export, .pdf-export * {
          color: #000000 !important;
          background-color: #ffffff !important;
        }
        .pdf-export {
          font-size: 11px !important;
          line-height: 1.5 !important;
          color: #000000 !important;
          background-color: #ffffff !important;
          padding: 0 5mm 2mm 5mm !important; /* Consistent padding */
          page-break-inside: avoid !important; /* Keep content together */
          orphans: 3; /* Minimum lines at bottom of page */
          widows: 3;  /* Minimum lines at top of page */
        }
        .pdf-export h1 { 
          font-size: 1.8em !important;
          color: #000000 !important;
        }
        .pdf-export h2 { 
          font-size: 1.5em !important;
          color: #000000 !important;
        }
        .pdf-export h3 { 
          font-size: 1.3em !important;
          color: #000000 !important;
        }
        .pdf-export h4 { 
          font-size: 1.1em !important;
          color: #000000 !important;
        }
        .pdf-export p, 
        .pdf-export li { 
          margin: 0.3em 0 !important;
          line-height: 1.5 !important;
          color: #000000 !important;
          padding-bottom: 0.5mm !important;
          page-break-inside: avoid !important; /* Keep paragraphs together */
          page-break-after: avoid !important; /* Avoid page break after */
        }
        
        /* Keep headings with their content */
        .pdf-export h1, 
        .pdf-export h2, 
        .pdf-export h3, 
        .pdf-export h4 {
          page-break-after: avoid !important;
          page-break-inside: avoid !important;
        }
        
        /* Keep lists together */
        .pdf-export ul, 
        .pdf-export ol {
          page-break-inside: avoid !important;
          margin-top: 0.5em !important;
          margin-bottom: 0.5em !important;
        }
        .pdf-export table { 
          width: 100% !important;
          font-size: 10px !important;
          color: #000000 !important;
        }
        .pdf-export pre,
        .pdf-export code {
          margin: 0.5em 0 !important;
          padding: 0.8em 0.5em !important;
          background-color: #f5f5f5 !important;
          color: #000000 !important;
          border: 1px solid #e0e0e0 !important;
          line-height: 1.5 !important;
          overflow: visible !important;
          page-break-inside: avoid !important; /* Keep code blocks together */
          page-break-after: avoid !important;
        }
        
        /* Add page break control for sections */
        .pdf-export > * {
          page-break-inside: avoid !important;
          page-break-after: auto !important;
        }
        
        /* Ensure tables stay together */
        .pdf-export table {
          page-break-inside: auto !important;
        }
        .pdf-export table tr {
          page-break-inside: avoid !important;
          page-break-after: auto !important;
        }
      `;
      cardClone.prepend(style);
      
      // Create a container for the PDF content - minimal padding
      const container = document.createElement('div');
      container.style.position = 'fixed';
      container.style.left = '-9999px';
      container.style.top = '0';
      container.style.width = '210mm';
      container.style.padding = '5mm 8mm';
      container.style.backgroundColor = 'white';
      container.style.zIndex = '9999';
      
      // Add the cloned card to the container
      container.appendChild(cardClone);
      document.body.appendChild(container);
      
      // Wait for images to load
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Set container to full width of content
      container.style.width = '100%';
      container.style.overflow = 'visible';
      
      // Clean up the container
      const pdfButtons = container.querySelectorAll('button, .hidden, [data-pdf-ignore]');
      pdfButtons.forEach((el: Element) => el.remove());
      
      // Simple html2canvas configuration with minimal options
      const canvas = await html2canvas(container as HTMLElement, {
        useCORS: true,
        logging: false,
        allowTaint: true
      });
      
      // Calculate dimensions
      const width = canvas.width;
      const height = canvas.height;
      const ratio = width / height;
      
      // Set PDF page size (A4 dimensions in mm)
      const pageWidth = 210; // A4 width in mm
      const pageHeight = 297; // A4 height in mm
      
      // Calculate dimensions to fit content on a single page
      let contentWidth = pageWidth;
      let contentHeight = pageHeight;
      
      if (width / height > pageWidth / pageHeight) {
        // Content is wider than it is tall (landscape)
        contentHeight = pageWidth / ratio;
      } else {
        // Content is taller than it is wide (portrait)
        contentWidth = pageHeight * ratio;
      }
      
      // Create PDF
      const pdf = new jsPDF({
        orientation: contentWidth > pageWidth ? 'landscape' : 'portrait',
        unit: 'mm',
        format: [pageWidth, pageHeight]
      });
      
      // Add image to PDF
      pdf.addImage(
        canvas.toDataURL('image/png'),
        'PNG',
        0,
        0,
        contentWidth,
        contentHeight
      );
      
      // Clean up
      if (document.body.contains(container)) {
        document.body.removeChild(container);
      }
      
      // Save the PDF
      pdf.save(`${title.toLowerCase().replace(/\s+/g, '-')}.pdf`);
      
    } catch (error) {
      console.error('Error generating PDF:', error);
      // Fallback to text download if PDF generation fails
      handleDownload(content, `${title.toLowerCase().replace(/\s+/g, '-')}.txt`);
    }
  };

  const formatText = (content: unknown, isCoverLetter = false) => {
    // Handle undefined, null, or non-string values
    if (content === null || content === undefined) {
      return <p className="italic text-muted-foreground">No content available</p>;
    }
    
    // If the content is not a string, try to convert it
    const text = String(content);

    // For cover letter, preserve newlines by replacing them with <br />
    if (isCoverLetter) {
      return (
        <div className={cn("whitespace-pre-line text-base leading-[1.6]", READING_WIDTH)}>
          {text}
        </div>
      );
    }
    
    const CodeBlock: MarkdownComponent = ({ inline, className, children, ...props }) => {
      if (inline) {
        return (
          <code className="bg-muted px-1.5 py-0.5 rounded text-sm font-mono" {...props}>
            {children}
          </code>
        );
      }

      const match = /language-(\w+)/.exec(className || '');
      const language = match?.[1] || 'javascript';
      const code = String(children).replace(/\n$/, '');

      return (
        <div className="rounded-md overflow-hidden my-4">
          <SyntaxHighlighter
            style={vscDarkPlus}
            language={language}
            PreTag="div"
            {...props}
          >
            {code}
          </SyntaxHighlighter>
        </div>
      );
    };
    
    return (
      <div className="text-base leading-[1.6]">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h1: ({ node, ...props }) => <h1 className="mb-4 mt-8 text-2xl font-bold first:mt-0" {...props} />,
            h2: ({ node, ...props }) => <h2 className="mb-3 mt-8 text-xl font-bold first:mt-0" {...props} />,
            h3: ({ node, ...props }) => <h3 className="mb-2 mt-6 text-lg font-semibold" {...props} />,
            p: ({ node, ...props }) => <p className={cn("mb-4 leading-[1.6]", READING_WIDTH)} {...props} />,
            ul: ({ node, ...props }) => <ul className={cn("mb-4 list-disc space-y-1 pl-6", READING_WIDTH)} {...props} />,
            ol: ({ node, ...props }) => <ol className={cn("mb-4 list-decimal space-y-1 pl-6", READING_WIDTH)} {...props} />,
            li: ({ node, ...props }) => <li className="leading-[1.6]" {...props} />,
            a: ({ node, ...props }) => (
              <a 
                className="text-brand-text underline underline-offset-2 hover:text-brand-text" 
                target="_blank" 
                rel="noopener noreferrer"
                {...props}
              />
            ),
            code: CodeBlock as any,
            table: ({ node, ...props }) => (
              <div className="my-4 overflow-x-auto rounded-lg border border-border">
                <table className="min-w-full border-collapse" {...props} />
              </div>
            ),
            thead: ({ node, ...props }) => <thead className="bg-muted" {...props} />,
            th: ({ node, ...props }) => (
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border" {...props} />
            ),
            td: ({ node, ...props }) => (
              <td className="px-4 py-3 align-top text-sm border-b border-border" {...props} />
            ),
            blockquote: ({ node, ...props }) => (
              <blockquote className="my-4 border-l-4 border-border pl-4 italic text-muted-foreground" {...props} />
            ),
          }}
        >
          {text}
        </ReactMarkdown>
      </div>
    );
  };

  const interviewSections = data.interview_questions
    ? [
        { key: "tech", title: "Technical Questions", items: data.interview_questions.technical_questions },
        { key: "beh", title: "Behavioral Questions", items: data.interview_questions.behavioral_questions },
        { key: "sys", title: "System Design Questions", items: data.interview_questions.system_design_questions },
        { key: "job", title: "Job-Specific Questions", items: data.interview_questions.job_specific_questions },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="text-3xl font-bold tracking-tight focus-visible:outline-none focus-visible:ring-0"
          >
            Your results are ready
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
            {data.jobTitle && <span>For: {data.jobTitle}</span>}
            {data.resume_analysis && (
              <span className="inline-flex items-center rounded-md border border-border px-2 py-0.5 text-sm font-semibold text-foreground">
                Match score {Math.max(0, Math.min(100, Math.round(Number(data.resume_analysis.score) || 0)))}%
              </span>
            )}
          </p>
        </div>
        {onBack && (
          <Button variant="outline" onClick={onBack} className="h-11 cursor-pointer gap-2 self-start">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Form
          </Button>
        )}
      </div>

      <div className="sticky top-14 z-40 -mx-4 border-b border-border bg-background px-4 sm:mx-0 sm:px-0">
        <div role="tablist" aria-label="Result sections" className="flex gap-6 overflow-x-auto">
          {tabs.map((tab, index) => {
            const isActive = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`panel-${tab.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={cn(
                  "-mb-px inline-flex min-h-11 flex-shrink-0 cursor-pointer items-center whitespace-nowrap border-b-2 px-1 text-sm font-medium transition-colors duration-200",
                  isActive
                    ? "border-brand text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <span className="sr-only" role="status" aria-live="polite">
        {copiedKey ? "Copied to clipboard" : downloadedKey ? "Download started" : ""}
      </span>

      <div role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`} tabIndex={0} className="rounded-lg">
        {activeTab === "cover" && (
          <Card data-card-type="cover" >
            <CardHeader className="flex flex-col gap-4 p-6 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                  Cover Letter
                </CardTitle>
                <CardDescription className="mt-1.5">A draft written for this role. Review it before you send it.</CardDescription>
              </div>
              <ActionButtons
                copied={copiedKey === "cover"}
                downloaded={downloadedKey === "cover"}
                onCopy={() => handleCopy("cover", data.cover_letter)}
                onDownload={() => downloadText("cover", data.cover_letter, "cover-letter.txt")}
                downloadLabel="Download cover letter as text file"
              />
            </CardHeader>
            <CardContent className="p-6 pt-0">{formatText(data.cover_letter, true)}</CardContent>
          </Card>
        )}

        {activeTab === "roadmap" && (
          <Card data-card-type="roadmap" >
            <CardHeader className="flex flex-col gap-4 p-6 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5" aria-hidden="true" />
                  Learning Roadmap
                </CardTitle>
                <CardDescription className="mt-1.5">Step-by-step learning path to enhance your skills</CardDescription>
              </div>
              <ActionButtons
                copied={copiedKey === "roadmap"}
                downloaded={downloadedKey === "roadmap"}
                busy={pdfBusyKey === "roadmap"}
                onCopy={() => handleCopy("roadmap", data.learning_roadmap)}
                onDownload={() => downloadPdf("roadmap", data.learning_roadmap, "Learning Roadmap")}
                downloadLabel="Download learning roadmap as PDF"
              />
            </CardHeader>
            <CardContent className="p-6 pt-0">{formatText(data.learning_roadmap)}</CardContent>
          </Card>
        )}

        {activeTab === "analysis" && data.resume_analysis && (
          <Card data-card-type="resume-analysis" >
            <CardHeader className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Target className="h-5 w-5" aria-hidden="true" />
                  Resume Analysis
                </CardTitle>
                <CardDescription className="mt-1.5">How well your resume matches the job description</CardDescription>
              </div>
              <ScoreGauge score={data.resume_analysis.score} />
            </CardHeader>
            <CardContent className="space-y-8 p-6 pt-0">
              <section aria-labelledby="missing-skills">
                <h3 id="missing-skills" className="mb-3 text-lg font-semibold">Missing Skills</h3>
                {data.resume_analysis.missing_skills.length > 0 ? (
                  <ul className="flex flex-wrap gap-2">
                    {data.resume_analysis.missing_skills.map((skill, i) => (
                      <li key={i} className="rounded-md border border-amber-600/40 bg-amber-500/10 px-3 py-1 text-sm text-amber-900 dark:text-amber-300">
                        {skill}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">No major skills missing. Good job!</p>
                )}
              </section>

              <section aria-labelledby="improvements">
                <h3 id="improvements" className="mb-3 text-lg font-semibold">Areas for Improvement</h3>
                <ul className={cn("space-y-3", READING_WIDTH)}>
                  {data.resume_analysis.areas_for_improvement.map((item, i) => (
                    <li key={i} className="flex items-start gap-3 leading-[1.6]">
                      <Check className="mt-1 h-4 w-4 flex-shrink-0 text-brand-text" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
              </section>

              <section aria-labelledby="feedback" className="rounded-lg bg-muted/60 p-4">
                <h3 id="feedback" className="mb-2 text-lg font-semibold">Feedback</h3>
                <p className={cn("whitespace-pre-line leading-[1.6]", READING_WIDTH)}>{data.resume_analysis.feedback}</p>
              </section>
            </CardContent>
          </Card>
        )}

        {activeTab === "interview" && data.interview_questions && (
          <Card data-card-type="interview-questions" >
            <CardHeader className="p-6">
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5" aria-hidden="true" />
                Interview Preparation
              </CardTitle>
              <CardDescription className="mt-1.5">
                Practice these questions to prepare for your {data.jobTitle || 'next'} interview
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6 p-6 pt-0 md:grid-cols-2">
              {interviewSections.map((section) => (
                <section key={section.key} aria-labelledby={`iq-${section.key}`} className="rounded-lg border border-border p-4">
                  <h3 id={`iq-${section.key}`} className="mb-3 flex items-center gap-2 text-base font-semibold">
                    {section.title}
                  </h3>
                  <ol className="list-decimal space-y-3 pl-5 leading-[1.6] marker:text-muted-foreground">
                    {section.items.map((question, i) => (
                      <li key={`${section.key}-${i}`}>{question}</li>
                    ))}
                  </ol>
                </section>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
