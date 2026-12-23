'use client';

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  FileText,
  Download,
  ArrowLeft,
  Copy,
  Check,
  Loader2,
  Route,
  Target,
  MessageSquare,
  ChevronDown,
  AlertTriangle,
  ListChecks,
  Lightbulb,
  ExternalLink,
  Info,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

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

interface NavItem {
  id: TabId;
  label: string;
  meta: string;
  icon: LucideIcon;
}

interface Milestone {
  title: string;
  duration?: string;
  skills: string[];
  links: ResourceLink[];
  steps: string[];
  build?: string;
  body: string;
}

interface ResourceLink {
  label: string;
  url: string;
}

interface QuestionGroup {
  key: string;
  title: string;
  tip: string;
  items: string[];
}

const FEEDBACK_MS = 2000;
const SCORE_STRONG = 75;
const SCORE_MODERATE = 50;
const MAX_SKILL_CHIPS = 8;

const EMOJI_PATTERN = new RegExp("[\\p{Extended_Pictographic}\\uFE0F\\u200D]", "gu");
const DURATION_PREFIX = /^((?:months?|weeks?|phase|days?|stage|step)\s*\d+(?:\s*[-–]\s*\d+)?)\s*[:\-–]\s*(.+)$/i;
const DURATION_SUFFIX = /^(.*?)\s*\(((?:months?|weeks?|days?)\s*\d+(?:\s*[-–]\s*\d+)?)\)\s*$/i;
const MARKDOWN_LINK = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;

const QUESTION_TIPS: Record<string, string> = {
  tech: "Start with a one-line definition, then give a short example from your own work. Name one trade-off.",
  beh: "Use the STAR steps: Situation, Task, Action, Result. End with what you learned.",
  sys: "Clarify the requirements first. Sketch the main parts, then discuss scale and trade-offs.",
  job: "Link your answer to the job description. Use a real project to show how you would do it.",
};

const cardClass = "rounded-lg border border-border bg-card";
const chipClass = "inline-flex items-center rounded-md border border-border bg-muted px-2 py-0.5 text-xs font-medium text-foreground";
const sectionLabelClass = "text-[13px] font-medium text-muted-foreground";

const stripEmoji = (text: string): string => text.replace(EMOJI_PATTERN, "").replace(/[ \t]{2,}/g, " ");

const asStrings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim().length > 0) : [];

const clampScore = (score: unknown): number => Math.max(0, Math.min(100, Math.round(Number(score) || 0)));

const plural = (count: number, singular: string, pluralForm = `${singular}s`): string =>
  `${count} ${count === 1 ? singular : pluralForm}`;

function parseMilestoneHeading(raw: string): { title: string; duration?: string } {
  const clean = stripEmoji(raw).replace(/\*\*/g, "").trim();
  const prefix = DURATION_PREFIX.exec(clean);
  if (prefix) return { title: prefix[2].trim(), duration: prefix[1].trim() };
  const suffix = DURATION_SUFFIX.exec(clean);
  if (suffix) return { title: suffix[1].trim(), duration: suffix[2].trim() };
  return { title: clean };
}

function extractLinks(text: string): ResourceLink[] {
  const found: ResourceLink[] = [];
  const pattern = new RegExp(MARKDOWN_LINK.source, "g");
  let match = pattern.exec(text);
  while (match) {
    found.push({ label: match[1], url: match[2] });
    match = pattern.exec(text);
  }
  return found;
}

function extractSkills(lines: string[]): string[] {
  const bold: string[] = [];
  const headings: string[] = [];
  lines.forEach((line) => {
    const item = /^\s{0,3}[-*]\s+\*\*(.+?)\*\*/.exec(line);
    if (item) bold.push(stripEmoji(item[1]).replace(/:$/, "").trim());
    const heading = /^###\s+(.+)$/.exec(line);
    if (heading) headings.push(parseMilestoneHeading(heading[1]).title);
  });
  // "Build:" marks the milestone project, not a skill.
  const source = (bold.length > 0 ? bold : headings).filter((skill) => !BUILD_LABEL.test(`${skill}:`));
  return Array.from(new Set(source.filter(Boolean)));
}

const BUILD_LABEL = /^\s*(?:[-*]\s+)?\*{0,2}Build:\*{0,2}\s*/i;
const BULLET = /^\s{0,3}[-*]\s+(.+)$/;

// Top-level bullets become steps; the "**Build:**" line becomes the milestone project.
function extractStepsAndBuild(lines: string[]): { steps: string[]; build?: string } {
  const steps: string[] = [];
  let build: string | undefined;
  lines.forEach((line) => {
    if (BUILD_LABEL.test(line)) {
      build = stripEmoji(line.replace(BUILD_LABEL, "")).trim() || undefined;
      return;
    }
    const bullet = BULLET.exec(line);
    if (bullet) steps.push(stripEmoji(bullet[1]).replace(/\*\*/g, "").trim());
  });
  return { steps: steps.filter(Boolean), build };
}

// The roadmap arrives as markdown. Each "##" section becomes one milestone.
function parseRoadmap(markdown: unknown): Milestone[] {
  if (typeof markdown !== "string" || !markdown.trim()) return [];
  const lines = markdown.split("\n");
  const sections: { heading: string; lines: string[] }[] = [];
  lines.forEach((line) => {
    const heading = /^##\s+(.+)$/.exec(line);
    if (heading) {
      sections.push({ heading: heading[1], lines: [] });
    } else if (sections.length > 0) {
      sections[sections.length - 1].lines.push(line);
    }
  });
  if (sections.length === 0) {
    sections.push({ heading: "Learning plan", lines: lines.filter((l) => !/^#\s/.test(l)) });
  }
  return sections.map((section) => {
    const { title, duration } = parseMilestoneHeading(section.heading);
    const body = stripEmoji(section.lines.join("\n")).trim();
    const { steps, build } = extractStepsAndBuild(section.lines);
    return { title: title || "Milestone", duration, skills: extractSkills(section.lines), links: extractLinks(body), steps, build, body };
  });
}

function toQuestionGroups(questions: InterviewQuestions | undefined): QuestionGroup[] {
  if (!questions) return [];
  return [
    { key: "tech", title: "Technical", tip: QUESTION_TIPS.tech, items: asStrings(questions.technical_questions) },
    { key: "beh", title: "Behavioral", tip: QUESTION_TIPS.beh, items: asStrings(questions.behavioral_questions) },
    { key: "sys", title: "System design", tip: QUESTION_TIPS.sys, items: asStrings(questions.system_design_questions) },
    { key: "job", title: "Role-specific", tip: QUESTION_TIPS.job, items: asStrings(questions.job_specific_questions) },
  ].filter((group) => group.items.length > 0);
}

const markdownComponents: Components = {
  h1: ({ node, ...props }) => <h3 className="mb-2 mt-5 text-[15px] font-semibold first:mt-0" {...props} />,
  h2: ({ node, ...props }) => <h3 className="mb-2 mt-5 text-[15px] font-semibold first:mt-0" {...props} />,
  h3: ({ node, ...props }) => <h4 className="mb-1.5 mt-4 text-sm font-semibold first:mt-0" {...props} />,
  h4: ({ node, ...props }) => <h5 className="mb-1.5 mt-3 text-sm font-medium first:mt-0" {...props} />,
  p: ({ node, ...props }) => <p className="mb-3 text-sm leading-relaxed last:mb-0" {...props} />,
  ul: ({ node, ...props }) => <ul className="mb-3 list-disc space-y-1 pl-5 text-sm leading-relaxed marker:text-muted-foreground" {...props} />,
  ol: ({ node, ...props }) => <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm leading-relaxed marker:text-muted-foreground" {...props} />,
  li: ({ node, ...props }) => <li className="leading-relaxed" {...props} />,
  a: ({ node, ...props }) => (
    <a className="text-brand-text underline underline-offset-2" target="_blank" rel="noopener noreferrer" {...props} />
  ),
  code: ({ node, className, children }) => {
    const text = String(children ?? "");
    const language = /language-(\w+)/.exec(className || "")?.[1];
    if (!language && !text.includes("\n")) {
      return <code className="rounded bg-muted px-1 py-0.5 font-mono text-[13px]">{children}</code>;
    }
    return (
      <div className="my-3 overflow-hidden rounded-md text-[13px]">
        <SyntaxHighlighter style={vscDarkPlus} language={language ?? "javascript"} PreTag="div">
          {text.replace(/\n$/, "")}
        </SyntaxHighlighter>
      </div>
    );
  },
  table: ({ node, ...props }) => (
    <div className="thin-scrollbar my-3 overflow-x-auto rounded-md border border-border">
      <table className="min-w-full border-collapse text-[13px]" {...props} />
    </div>
  ),
  thead: ({ node, ...props }) => <thead className="bg-muted" {...props} />,
  th: ({ node, ...props }) => (
    <th className="border-b border-border px-3 py-2 text-left text-xs font-semibold text-muted-foreground" {...props} />
  ),
  td: ({ node, ...props }) => <td className="border-b border-border px-3 py-2 align-top" {...props} />,
  blockquote: ({ node, ...props }) => (
    <blockquote className="my-3 border-l-2 border-border pl-3 text-muted-foreground" {...props} />
  ),
};

function EmptyState({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-6 py-12 text-center">
      <Info className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
      <p className="mt-3 text-[15px] font-semibold">{title}</p>
      <p className="mt-1 max-w-sm text-[13px] text-muted-foreground">{hint}</p>
    </div>
  );
}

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
    <div className="flex flex-shrink-0 items-center gap-1.5" data-pdf-ignore>
      {onCopy && (
        <Button variant="outline" size="sm" onClick={onCopy} className="h-11 cursor-pointer gap-2 text-[13px] transition-colors duration-150">
          {copied ? <Check className="h-4 w-4 text-green-700 dark:text-green-400" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
          {copied ? "Copied" : "Copy"}
        </Button>
      )}
      <Button
        variant="ghost"
        size="sm"
        onClick={onDownload}
        disabled={busy}
        className="h-11 cursor-pointer gap-2 text-[13px] text-muted-foreground transition-colors duration-150 hover:text-foreground"
        aria-label={downloadLabel}
      >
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
  const value = clampScore(score);
  const radius = 44;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="relative h-28 w-28 flex-shrink-0" role="img" aria-label={`Match score ${value} percent`}>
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
          className="stroke-[hsl(var(--brand))] transition-all duration-200"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[28px] font-semibold leading-none tracking-[-0.02em] text-brand-text">{value}</span>
        <span className="mt-1 text-xs text-muted-foreground">of 100</span>
      </div>
    </div>
  );
}

function StatTile({ label, value, icon: Icon }: { label: string; value: string; icon: LucideIcon }) {
  return (
    <div className="rounded-lg border border-border bg-background px-3 py-3">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </div>
      <p className="mt-1 text-lg font-semibold tracking-[-0.02em]">{value}</p>
    </div>
  );
}

interface MilestoneCardProps {
  milestone: Milestone;
  index: number;
  total: number;
  open: boolean;
  onToggle: () => void;
}

function MilestoneCard({ milestone, index, total, open, onToggle }: MilestoneCardProps) {
  const visibleSkills = milestone.skills.slice(0, MAX_SKILL_CHIPS);
  const hiddenSkills = milestone.skills.length - visibleSkills.length;
  const detailsId = `milestone-body-${index}`;

  return (
    <li className="relative pb-3 pl-9 last:pb-0 before:absolute before:bottom-0 before:left-[11px] before:top-[34px] before:w-px before:bg-border last:before:hidden">
      <span
        aria-hidden="true"
        className="absolute left-0 top-[10px] flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-xs font-medium text-muted-foreground"
      >
        {index + 1}
      </span>
      <article className={cn(cardClass, "p-4")}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="text-[15px] font-semibold tracking-[-0.01em]">{milestone.title}</h3>
          {milestone.duration && <span className={chipClass}>{milestone.duration}</span>}
          <span className="ml-auto text-xs text-muted-foreground">{index + 1} of {total}</span>
        </div>

        {visibleSkills.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Skills">
            {visibleSkills.map((skill) => (
              <li key={skill} className={chipClass}>{skill}</li>
            ))}
            {hiddenSkills > 0 && <li className="inline-flex items-center px-1 text-xs text-muted-foreground">+{hiddenSkills} more</li>}
          </ul>
        )}

        {milestone.links.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1" aria-label="Resources">
            {milestone.links.map((link) => (
              <li key={link.url}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[13px] text-brand-text underline-offset-2 hover:underline"
                >
                  {link.label}
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        )}

        {milestone.steps.length > 0 && (
          <ul className="mt-3 space-y-1.5 text-[14px] leading-relaxed text-muted-foreground">
            {milestone.steps.map((step) => (
              <li key={step} className="flex gap-2">
                <span aria-hidden="true" className="mt-[9px] h-1 w-1 flex-shrink-0 rounded-full bg-muted-foreground/60" />
                <span>{step}</span>
              </li>
            ))}
          </ul>
        )}

        {milestone.build && (
          <p className="mt-3 rounded-md border border-border bg-muted/50 px-3 py-2 text-[14px] leading-relaxed">
            <span className="font-semibold text-foreground">Build: </span>
            <span className="text-muted-foreground">{milestone.build}</span>
          </p>
        )}

        {milestone.body && milestone.steps.length === 0 && !milestone.build && (
          <>
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={open}
              aria-controls={detailsId}
              data-pdf-ignore
              className="-mb-2 mt-2 inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-md text-[13px] font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
            >
              <ChevronDown className={cn("h-4 w-4 transition-transform duration-150", open && "rotate-180")} aria-hidden="true" />
              {open ? "Hide details" : "Show details"}
            </button>
            <div
              id={detailsId}
              data-collapsible
              className={cn("grid transition-[grid-template-rows] duration-150", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}
            >
              <div className="overflow-hidden">
                <div className="mt-3 border-t border-border pt-3">
                  <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                    {milestone.body}
                  </ReactMarkdown>
                </div>
              </div>
            </div>
          </>
        )}
      </article>
    </li>
  );
}

interface QuestionItemProps {
  id: string;
  number: number;
  question: string;
  tip: string;
  open: boolean;
  onToggle: () => void;
}

function QuestionItem({ id, number, question, tip, open, onToggle }: QuestionItemProps) {
  return (
    <li className="border-b border-border last:border-b-0">
      <h4>
        <button
          type="button"
          id={`${id}-trigger`}
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          onClick={onToggle}
          className="flex min-h-11 w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-accent/60"
        >
          <span className="mt-px flex h-5 w-6 flex-shrink-0 items-center justify-center text-xs font-medium tabular-nums text-muted-foreground">
            {number}
          </span>
          <span className="flex-1 text-sm leading-relaxed">{question}</span>
          <ChevronDown
            className={cn("mt-0.5 h-4 w-4 flex-shrink-0 text-muted-foreground transition-transform duration-150", open && "rotate-180")}
            aria-hidden="true"
          />
        </button>
      </h4>
      <div
        id={`${id}-panel`}
        role="region"
        aria-labelledby={`${id}-trigger`}
        aria-hidden={!open}
        className={cn("grid transition-[grid-template-rows] duration-150", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}
      >
        <div className="overflow-hidden">
          <div className="mx-4 mb-3 ml-[52px] flex items-start gap-2 rounded-md bg-muted px-3 py-2.5 text-[13px] leading-relaxed">
            <Lightbulb className="mt-0.5 h-4 w-4 flex-shrink-0 text-muted-foreground" aria-hidden="true" />
            <p>
              <span className="font-medium">How to approach it. </span>
              {tip}
            </p>
          </div>
        </div>
      </div>
    </li>
  );
}

export default function ResultsDisplay({ data, onBack }: ResultsDisplayProps) {
  const [activeTab, setActiveTab] = useState<TabId>("cover");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadedKey, setDownloadedKey] = useState<string | null>(null);
  const [pdfBusyKey, setPdfBusyKey] = useState<string | null>(null);
  const [openMilestones, setOpenMilestones] = useState<Record<number, boolean>>({});
  const [openQuestions, setOpenQuestions] = useState<Record<string, boolean>>({});
  const [reviewed, setReviewed] = useState<Record<string, boolean>>({});
  const headingRef = useRef<HTMLHeadingElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollPositions = useRef<Partial<Record<TabId, number>>>({});

  // Move the reader to the top of the new page and announce it
  useEffect(() => {
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  // Each section keeps its own scroll position when the reader switches back
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollPositions.current[activeTab] ?? 0;
  }, [activeTab]);

  const milestones = parseRoadmap(data.learning_roadmap);
  const questionGroups = toQuestionGroups(data.interview_questions);
  const questionCount = questionGroups.reduce((sum, group) => sum + group.items.length, 0);
  const reviewedCount = Object.keys(reviewed).length;
  const coverLetter = typeof data.cover_letter === "string" ? data.cover_letter : "";
  const coverWords = coverLetter.trim() ? coverLetter.trim().split(/\s+/).length : 0;
  const videoLinks = (Array.isArray(data.youtube_links) ? data.youtube_links : []).filter(
    (link) => typeof link?.url === "string" && typeof link?.title === "string"
  );
  const analysis = data.resume_analysis;
  const score = analysis ? clampScore(analysis.score) : 0;
  const missingSkills = asStrings(analysis?.missing_skills);
  const improvements = asStrings(analysis?.areas_for_improvement);
  const feedback = typeof analysis?.feedback === "string" ? analysis.feedback.trim() : "";
  const matchLabel = score >= SCORE_STRONG ? "Strong match" : score >= SCORE_MODERATE ? "Moderate match" : "Needs work";

  const navItems: NavItem[] = [
    { id: "cover", label: "Cover Letter", meta: coverWords ? plural(coverWords, "word") : "Empty", icon: FileText },
    { id: "roadmap", label: "Learning Roadmap", meta: plural(milestones.length, "milestone"), icon: Route },
    ...(analysis ? [{ id: "analysis" as const, label: "Resume Analysis", meta: `Score ${score}`, icon: Target }] : []),
    ...(data.interview_questions
      ? [{ id: "interview" as const, label: "Interview Prep", meta: plural(questionCount, "question"), icon: MessageSquare }]
      : []),
  ];
  const active = navItems.find((item) => item.id === activeTab) ?? navItems[0];

  const changeTab = (id: TabId) => {
    if (scrollRef.current) scrollPositions.current[activeTab] = scrollRef.current.scrollTop;
    setActiveTab(id);
  };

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
    const last = navItems.length - 1;
    const targets: Record<string, number> = {
      ArrowRight: (index + 1) % navItems.length,
      ArrowDown: (index + 1) % navItems.length,
      ArrowLeft: (index - 1 + navItems.length) % navItems.length,
      ArrowUp: (index - 1 + navItems.length) % navItems.length,
      Home: 0,
      End: last,
    };
    const target = targets[e.key];
    if (target === undefined) return;
    e.preventDefault();
    const next = navItems[target];
    changeTab(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };

  const toggleQuestion = (id: string) => {
    setOpenQuestions((prev) => ({ ...prev, [id]: !prev[id] }));
    setReviewed((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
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
        
        /* Show collapsed milestone details and the section title in the export */
        .pdf-export [data-collapsible] {
          display: block !important;
          grid-template-rows: none !important;
        }
        .pdf-export [data-collapsible] > * {
          overflow: visible !important;
        }
        .pdf-export .pdf-only {
          position: static !important;
          width: auto !important;
          height: auto !important;
          margin: 0 0 0.6em 0 !important;
          clip: auto !important;
          overflow: visible !important;
          font-size: 1.5em !important;
          font-weight: 600 !important;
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

  const panelHeader = (actions?: React.ReactNode, extra?: React.ReactNode) => (
    <div className="sticky top-[104px] z-20 flex min-h-14 flex-shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border bg-card px-4 py-1 lg:static">
      <div className="flex min-w-0 items-center gap-2.5">
        <active.icon className="h-4 w-4 flex-shrink-0 text-muted-foreground" aria-hidden="true" />
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{active.label}</h2>
        {extra}
      </div>
      {actions}
    </div>
  );

  const renderCover = () =>
    coverLetter.trim() ? (
      <div className="mx-auto max-w-[68ch] rounded-lg border border-border bg-card px-6 py-8 sm:px-10 sm:py-10">
        <div className="whitespace-pre-line text-[15px] leading-[1.7]">{coverLetter}</div>
      </div>
    ) : (
      <EmptyState title="No cover letter yet" hint="The draft did not come back. Go back to the form and try again." />
    );

  const renderRoadmap = () =>
    milestones.length > 0 || videoLinks.length > 0 ? (
      <div className="mx-auto max-w-3xl">
        {milestones.length > 0 && (
          <ol className="list-none">
            {milestones.map((milestone, index) => (
              <MilestoneCard
                key={`${index}-${milestone.title}`}
                milestone={milestone}
                index={index}
                total={milestones.length}
                open={Boolean(openMilestones[index])}
                onToggle={() => setOpenMilestones((prev) => ({ ...prev, [index]: !prev[index] }))}
              />
            ))}
          </ol>
        )}
        {videoLinks.length > 0 && (
          <section aria-labelledby="videos-title" className={cn(cardClass, "mt-4 p-4")}>
            <h3 id="videos-title" className="text-[15px] font-semibold">Video resources</h3>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
              {videoLinks.map((link) => (
                <li key={link.url}>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[13px] text-brand-text underline-offset-2 hover:underline"
                  >
                    {link.title}
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    ) : (
      <EmptyState title="No roadmap yet" hint="The learning plan did not come back. Go back to the form and try again." />
    );

  const renderAnalysis = () => {
    if (!analysis) return null;
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <section aria-label="Match overview" className={cn(cardClass, "flex flex-col gap-5 p-5 sm:flex-row sm:items-center")}>
          <ScoreGauge score={score} />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">{matchLabel}</p>
            <p className="mt-0.5 text-[13px] text-muted-foreground">How closely your resume fits this job description.</p>
            <div className="mt-4 grid grid-cols-1 gap-3 min-[480px]:grid-cols-3">
              <StatTile label="Match score" value={`${score} / 100`} icon={Target} />
              <StatTile label="Missing skills" value={String(missingSkills.length)} icon={AlertTriangle} />
              <StatTile label="Improvements" value={String(improvements.length)} icon={ListChecks} />
            </div>
          </div>
        </section>

        <div className="grid gap-4 md:grid-cols-2">
          <section aria-labelledby="gaps-title" className={cn(cardClass, "p-5")}>
            <h3 id="gaps-title" className="flex items-center gap-2 text-[15px] font-semibold">
              <AlertTriangle className="h-4 w-4 text-amber-700 dark:text-amber-400" aria-hidden="true" />
              Gaps: missing skills
            </h3>
            {missingSkills.length > 0 ? (
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {missingSkills.map((skill) => (
                  <li
                    key={skill}
                    className="rounded-md border border-amber-600/40 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-900 dark:text-amber-300"
                  >
                    {skill}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 flex items-center gap-2 text-[13px] text-muted-foreground">
                <Check className="h-4 w-4 text-green-700 dark:text-green-400" aria-hidden="true" />
                No major skills missing.
              </p>
            )}
          </section>

          <section aria-labelledby="improve-title" className={cn(cardClass, "p-5")}>
            <h3 id="improve-title" className="flex items-center gap-2 text-[15px] font-semibold">
              <ListChecks className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Improvements
            </h3>
            {improvements.length > 0 ? (
              <ul className="mt-3 space-y-2.5">
                {improvements.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-sm leading-relaxed">
                    <Check className="mt-1 h-3.5 w-3.5 flex-shrink-0 text-green-700 dark:text-green-400" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[13px] text-muted-foreground">No suggestions for this resume.</p>
            )}
          </section>
        </div>

        {feedback && (
          <section aria-labelledby="feedback-title" className={cn(cardClass, "p-5")}>
            <h3 id="feedback-title" className="text-[15px] font-semibold">Feedback</h3>
            <p className="mt-2 max-w-[75ch] whitespace-pre-line text-sm leading-relaxed">{feedback}</p>
          </section>
        )}
      </div>
    );
  };

  const renderInterview = () =>
    questionGroups.length > 0 ? (
      <div className="mx-auto max-w-3xl space-y-4">
        {questionGroups.map((group) => (
          <section key={group.key} aria-labelledby={`iq-${group.key}`} className={cn(cardClass, "overflow-hidden")}>
            <h3
              id={`iq-${group.key}`}
              className="flex items-center justify-between border-b border-border px-4 py-3 text-[15px] font-semibold"
            >
              {group.title}
              <span className="text-xs font-normal text-muted-foreground">{plural(group.items.length, "question")}</span>
            </h3>
            <ol className="list-none">
              {group.items.map((question, i) => {
                const id = `iq-${group.key}-${i}`;
                return (
                  <QuestionItem
                    key={id}
                    id={id}
                    number={i + 1}
                    question={question}
                    tip={group.tip}
                    open={Boolean(openQuestions[id])}
                    onToggle={() => toggleQuestion(id)}
                  />
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    ) : (
      <EmptyState title="No questions yet" hint="The interview questions did not come back. Go back to the form and try again." />
    );

  const sectionBody: Record<TabId, { cardType: string; title: string; node: React.ReactNode }> = {
    cover: { cardType: "cover", title: "Cover Letter", node: renderCover() },
    roadmap: { cardType: "roadmap", title: "Learning Roadmap", node: renderRoadmap() },
    analysis: { cardType: "resume-analysis", title: "Resume Analysis", node: renderAnalysis() },
    interview: { cardType: "interview-questions", title: "Interview Prep", node: renderInterview() },
  };
  const current = sectionBody[active.id];

  return (
    <div className="flex flex-col gap-4 lg:h-full lg:min-h-0">
      <div className="flex flex-shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-lg font-semibold tracking-[-0.02em] focus-visible:outline-none focus-visible:ring-0"
          >
            Your results are ready
          </h1>
          {data.jobTitle && <p className="truncate text-[13px] text-muted-foreground">For: {data.jobTitle}</p>}
        </div>
        <div className="flex items-center gap-2">
          {analysis && (
            <span className="inline-flex h-8 items-center gap-1.5 rounded-md border border-brand/30 bg-brand/10 px-2.5 text-[13px] font-semibold text-brand-text">
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              Match score {score}%
            </span>
          )}
          {onBack && (
            <Button variant="outline" onClick={onBack} className="h-11 cursor-pointer gap-2 text-[13px]">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Form
            </Button>
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
        <div className="sticky top-14 z-30 -mx-4 border-b border-border bg-background px-4 sm:-mx-6 sm:px-6 lg:static lg:z-auto lg:mx-0 lg:w-[220px] lg:flex-shrink-0 lg:border-b-0 lg:bg-transparent lg:px-0">
          <div
            role="tablist"
            aria-label="Result sections"
            className="thin-scrollbar flex gap-1 overflow-x-auto lg:flex-col lg:gap-1 lg:overflow-visible"
          >
            {navItems.map((item, index) => {
              const isActive = item.id === activeTab;
              return (
                <button
                  key={item.id}
                  id={`tab-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`panel-${item.id}`}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => changeTab(item.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, index)}
                  className={cn(
                    "relative flex min-h-11 flex-shrink-0 cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-md px-3 text-left transition-colors duration-150 lg:min-h-[52px] lg:w-full lg:py-2",
                    isActive ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-brand transition-opacity duration-150 lg:inset-x-auto lg:bottom-2 lg:left-0 lg:top-2 lg:h-auto lg:w-0.5",
                      isActive ? "opacity-100" : "opacity-0"
                    )}
                  />
                  <item.icon className={cn("h-4 w-4 flex-shrink-0", isActive && "text-brand-text")} aria-hidden="true" />
                  <span className="flex flex-col">
                    <span className="text-[13px] font-medium leading-tight">{item.label}</span>
                    <span className="mt-0.5 hidden text-xs leading-tight text-muted-foreground lg:block">{item.meta}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <span className="sr-only" role="status" aria-live="polite">
          {copiedKey ? "Copied to clipboard" : downloadedKey ? "Download started" : ""}
        </span>

        <div
          role="tabpanel"
          id={`panel-${active.id}`}
          aria-labelledby={`tab-${active.id}`}
          tabIndex={0}
          className={cn(cardClass, "flex min-w-0 flex-col lg:min-h-0 lg:flex-1")}
        >
          {panelHeader(
            active.id === "cover" && coverLetter.trim() ? (
              <ActionButtons
                copied={copiedKey === "cover"}
                downloaded={downloadedKey === "cover"}
                onCopy={() => handleCopy("cover", data.cover_letter)}
                onDownload={() => downloadText("cover", data.cover_letter, "cover-letter.txt")}
                downloadLabel="Download cover letter as text file"
              />
            ) : active.id === "roadmap" && milestones.length > 0 ? (
              <ActionButtons
                copied={copiedKey === "roadmap"}
                downloaded={downloadedKey === "roadmap"}
                busy={pdfBusyKey === "roadmap"}
                onCopy={() => handleCopy("roadmap", data.learning_roadmap)}
                onDownload={() => downloadPdf("roadmap", data.learning_roadmap, "Learning Roadmap")}
                downloadLabel="Download learning roadmap as PDF"
              />
            ) : active.id === "interview" && questionCount > 0 ? (
              <div className="flex items-center gap-2 text-[13px] text-muted-foreground" aria-live="polite">
                <span>{reviewedCount} of {questionCount} reviewed</span>
                <span aria-hidden="true" className="block h-1 w-16 overflow-hidden rounded-full bg-border">
                  <span
                    className="block h-full rounded-full bg-foreground/70 transition-[width] duration-200"
                    style={{ width: `${(reviewedCount / questionCount) * 100}%` }}
                  />
                </span>
              </div>
            ) : undefined,
            active.id === "roadmap" && milestones.length > 0 ? (
              <span className="text-xs text-muted-foreground">{plural(milestones.length, "milestone")}</span>
            ) : undefined
          )}
          <div ref={scrollRef} className="thin-scrollbar rounded-b-lg bg-muted/60 p-4 sm:p-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            <div
              key={active.id}
              data-card-type={current.cardType}
              className="animate-in fade-in duration-150"
            >
              <div aria-hidden="true" className="pdf-only sr-only">{current.title}</div>
              {current.node}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
