'use client';

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import axios from "axios";
import { useState, useRef, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import ApiKeyModal from "./ApiKeyModal";
import { getApiKey, clearApiKey, saveApiKey } from "../../lib/apiKeyManager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { ResultData } from "./ResultsDisplay";
import {
  AlertCircle,
  Check,
  FileText,
  Loader2,
  RotateCcw,
  X,
} from "lucide-react";

// Define file validation schema
const fileSchema = z.custom<FileList>()
  .refine(
    (files) => files && files.length === 1,
    "Please upload your resume as a PDF"
  )
  .refine(
    (files) => files[0]?.type === "application/pdf",
    "Only PDF files are allowed"
  )
  .refine(
    (files) => files[0]?.size <= 5 * 1024 * 1024,
    "File size must be less than 5MB"
  );

const formSchema = z.object({
  jobTitle: z.string().min(1, "Job title is required"),
  jobDescription: z.string().min(20, "Job description must be at least 20 characters"),
  additionalInformation: z.string().optional(),
  resume: fileSchema,
});

type FormData = z.infer<typeof formSchema>;

interface UploadFormProps {
  onSuccess: (data: ResultData) => void;
}

const LOADING_STEPS = ["Reading your resume", "Matching it to the job", "Writing your results"] as const;
const STEP_INTERVAL_MS = 5000;
const REQUIRED_MARK = (
  <>
    <span aria-hidden="true" className="ml-0.5 text-red-600 dark:text-red-400">*</span>
    <span className="sr-only"> (required)</span>
  </>
);

const fieldClass = (hasError: boolean) =>
  cn(
    "h-10 w-full rounded-lg border-input bg-muted/40 text-sm shadow-[inset_0_1px_2px_hsl(var(--foreground)/0.05)] transition-colors duration-200 focus-visible:border-brand",
    hasError && "border-red-600 dark:border-red-400"
  );

function StepIndicator({ steps }: { steps: { label: string; done: boolean }[] }) {
  const completed = steps.filter((step) => step.done).length;
  return (
    <div className="w-full sm:w-48">
      <div
        role="progressbar"
        aria-label="Form progress"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={completed}
        aria-valuetext={`${completed} of ${steps.length} steps complete`}
        className="flex gap-1"
      >
        {steps.map((step) => (
          <span
            key={step.label}
            className={cn(
              "h-1.5 flex-1 rounded-full transition-colors duration-200",
              step.done ? "bg-brand" : "bg-input"
            )}
          />
        ))}
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {completed === steps.length ? "Ready to generate" : `Step ${completed + 1} of ${steps.length}: ${steps[completed].label}`}
      </p>
    </div>
  );
}

function LoadingPanel() {
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveStep((step) => Math.min(step + 1, LOADING_STEPS.length - 1));
    }, STEP_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  return (
    <div role="status" aria-live="polite" className="rounded-lg border border-border bg-muted/50 p-4">
      <p className="mb-3 text-sm font-medium">Working on your results. This takes about 5 to 20 seconds.</p>
      <ol className="space-y-2">
        {LOADING_STEPS.map((label, index) => {
          const isDone = index < activeStep;
          const isActive = index === activeStep;
          return (
            <li
              key={label}
              aria-current={isActive ? "step" : undefined}
              className={cn(
                "flex items-center gap-3 text-sm transition-colors duration-200",
                isActive ? "font-medium text-foreground" : "text-muted-foreground"
              )}
            >
              <span
                className={cn(
                  "flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border",
                  isDone && "border-brand bg-brand text-brand-foreground",
                  isActive && "border-brand text-brand-text"
                )}
              >
                {isDone ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : isActive ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <span className="text-xs">{index + 1}</span>
                )}
              </span>
              {label}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default function UploadForm({ onSuccess }: UploadFormProps) {
  const [loading, setLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [showAdditionalInfo, setShowAdditionalInfo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const router = useRouter();

  // Check for API key on component mount
  useEffect(() => {
    const savedApiKey = getApiKey();
    if (savedApiKey && typeof axios !== 'undefined') {
      axios.defaults.headers.common['x-api-key'] = savedApiKey;
    }
  }, [router]);

  const { 
    register, 
    handleSubmit, 
    formState: { errors, isDirty, isValid, isSubmitting },
    watch,
    reset,
    trigger
  } = useForm<FormData>({ 
    resolver: zodResolver(formSchema),
    mode: 'onChange', // Validate on change
    reValidateMode: 'onChange'
  });

  // Watch form fields to enable/disable submit button
  const jobTitle = watch('jobTitle');
  const jobDescription = watch('jobDescription');
  const additionalInformation = watch('additionalInformation');
  const resume = watch('resume');
  
  // Check if all required fields are filled
  const isFormValid = Boolean(
    jobTitle && 
    jobDescription && 
    resume?.length > 0 && 
    !errors.resume &&
    !isUploading
  );

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) {
      setIsDragging(true);
    }
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    // Only set to false if we're leaving the drop zone
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      const file = files[0];
      
      // Check if file is a PDF
      if (file.type !== 'application/pdf') {
        setError('Only PDF files are allowed');
        return;
      }
      
      // Create a new file list with the dropped file
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(file);
      
      // Update the file input
      if (fileInputRef.current) {
        fileInputRef.current.files = dataTransfer.files;
        
        // Create and dispatch a change event
        const event = new Event('change', { bubbles: true });
        fileInputRef.current.dispatchEvent(event);
        
        // Manually trigger form validation
        trigger('resume');
      }
    }
  };

  const handleClick = useCallback(() => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  }, []);

  // The server uses its own key; a visitor's saved key is sent only when present.
  const submitToApi = async (data: FormData) => {
    const formData = new FormData();
    formData.append('resume', data.resume[0]);
    formData.append('jobTitle', data.jobTitle);
    formData.append('jobDescription', data.jobDescription);
    if (data.additionalInformation) {
      formData.append('additionalInformation', data.additionalInformation);
    }

    const userApiKey = getApiKey();
    return axios.post('/api/analyze', formData, {
      headers: userApiKey ? { 'x-api-key': userApiKey } : undefined,
    });
  };

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    setIsUploading(true);
    setError(null);

    try {
      const response = await submitToApi(data);

      onSuccess(response.data);
      reset();
    } catch (err: any) {
      console.error('Error uploading resume:', err);
      
      // Check for API key related errors
      // The API returns { error: "message" }; older responses nested it as error.message.
      const apiError = err.response?.data?.error;
      const errorMessage =
        (typeof apiError === 'string' ? apiError : apiError?.message) || err.message || 'An unknown error occurred';
      const isApiKeyError = err.response?.status === 401 || err.response?.status === 403 || 
                         errorMessage.toLowerCase().includes('api key') ||
                         errorMessage.toLowerCase().includes('quota') ||
                         errorMessage.toLowerCase().includes('permission');
      
      if (isApiKeyError) {
        setShowApiKeyModal(true);
      } else {
        setError(errorMessage);
      }
    } finally {
      setLoading(false);
      setIsUploading(false);
    }
  };

  const handleRemoveFile = () => {
    if (!fileInputRef.current) return;
    fileInputRef.current.value = '';
    // Notify react-hook-form that the file list is now empty
    fileInputRef.current.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const handleZoneKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleClick();
    }
  };

  const selectedFile = resume?.length > 0 ? resume[0] : null;
  const descriptionLength = jobDescription?.length ?? 0;
  const progressSteps = [
    { label: "Job", done: Boolean(jobTitle) && descriptionLength >= 20 && !errors.jobDescription },
    { label: "Resume", done: Boolean(selectedFile) && !errors.resume },
    { label: "Generate", done: isFormValid },
  ];
  const isSubmitDisabled = !isFormValid || loading;

  const handleFormShortcut = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !isSubmitDisabled) {
      e.preventDefault();
      void handleSubmit(onSubmit)();
    }
  };

  return (
    <Card className="w-full text-sm shadow-none lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:flex lg:flex-col">
      <CardHeader className="flex flex-col gap-2 px-6 pb-3 pt-5 sm:flex-row sm:items-center sm:justify-between sm:space-y-0">
        <CardTitle className="text-lg font-semibold tracking-[-0.02em]">Upload your details</CardTitle>
        <StepIndicator steps={progressSteps} />
      </CardHeader>
      <CardContent className="px-6 pb-6 pt-0 lg:flex lg:flex-1 lg:flex-col">
        <form
          onSubmit={handleSubmit(onSubmit)}
          onKeyDown={handleFormShortcut}
          noValidate
          aria-busy={loading}
          className="lg:flex lg:flex-1 lg:flex-col"
        >
          <fieldset disabled={loading} className="min-w-0 space-y-4 lg:flex lg:flex-1 lg:flex-col">
            <div className="space-y-1.5">
              <Label htmlFor="jobTitle" className="text-[13px] font-medium">
                Job title{REQUIRED_MARK}
              </Label>
              <Input
                id="jobTitle"
                type="text"
                placeholder="e.g., Senior Software Engineer"
                aria-invalid={Boolean(errors.jobTitle)}
                aria-describedby={errors.jobTitle ? "jobTitle-error" : undefined}
                {...register("jobTitle")}
                className={fieldClass(Boolean(errors.jobTitle))}
              />
              {errors.jobTitle && (
                <p id="jobTitle-error" className="flex items-center gap-1 text-xs text-red-700 dark:text-red-400">
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  {errors.jobTitle.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5 lg:flex lg:min-h-[140px] lg:flex-1 lg:flex-col">
              <Label htmlFor="jobDescription" className="text-[13px] font-medium">
                Job description{REQUIRED_MARK}
              </Label>
              <Textarea
                id="jobDescription"
                placeholder="Paste the full job description here..."
                rows={4}
                aria-invalid={Boolean(errors.jobDescription)}
                aria-describedby={errors.jobDescription ? "jobDescription-error" : "jobDescription-help"}
                {...register("jobDescription")}
                className={cn(fieldClass(Boolean(errors.jobDescription)), "h-auto min-h-[88px] resize-y lg:flex-1")}
              />
              {errors.jobDescription ? (
                <p id="jobDescription-error" className="flex items-center gap-1 text-xs text-red-700 dark:text-red-400">
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  {errors.jobDescription.message}
                </p>
              ) : (
                <p id="jobDescription-help" className="text-xs text-muted-foreground">
                  Minimum 20 characters ({descriptionLength} so far).
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="resume" className="text-[13px] font-medium">
                Resume{REQUIRED_MARK}
              </Label>
              <div
                role="button"
                tabIndex={loading ? -1 : 0}
                aria-label="Upload resume PDF. Click or drag and drop."
                aria-describedby={errors.resume ? "resume-error" : "resume-help"}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center rounded-lg border bg-muted/40 h-24 px-4 py-3 text-center transition-colors duration-200",
                  isDragging
                    ? "border-brand bg-muted"
                    : "border-border hover:border-brand hover:bg-muted/70",
                  errors.resume && "border-red-600 dark:border-red-400",
                  loading && "pointer-events-none opacity-60",
                  selectedFile && "hidden"
                )}
                onDragOver={handleDragOver}
                onDragEnter={handleDragEnter}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={handleClick}
                onKeyDown={handleZoneKeyDown}
              >
                <input
                  id="resume"
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  tabIndex={-1}
                  {...register("resume", {
                    onChange: () => trigger("resume")
                  })}
                  ref={(e) => {
                    if (e) {
                      fileInputRef.current = e;
                      const { ref } = register('resume');
                      ref(e);
                    }
                  }}
                />
                <FileText
                  className={cn("mb-1 h-6 w-6", isDragging ? "text-brand-text" : "text-muted-foreground")}
                  aria-hidden="true"
                />
                <p className="text-sm">
                  {isDragging ? (
                    <span className="font-medium text-brand-text">Drop your resume here</span>
                  ) : (
                    <>
                      <span className="font-medium text-brand-text">Click to upload</span>{" "}
                      <span className="text-muted-foreground">or drag and drop</span>
                    </>
                  )}
                </p>
                <p id="resume-help" className="mt-1 text-xs text-muted-foreground">
                  PDF only, up to 5MB
                </p>
              </div>

              {selectedFile && (
                <div className="flex h-24 items-center gap-3 rounded-lg border border-border bg-muted/50 px-4">
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-background text-muted-foreground border border-border">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{selectedFile.name}</p>
                    <p className="text-xs text-muted-foreground">{(selectedFile.size / 1024).toFixed(1)} KB</p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={handleRemoveFile}
                    aria-label={`Remove ${selectedFile.name}`}
                    className="h-11 w-11 flex-shrink-0 cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              )}
              {errors.resume && (
                <p id="resume-error" className="flex items-center gap-1 text-xs text-red-700 dark:text-red-400">
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  {errors.resume.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  id="showAdditionalInfo"
                  checked={showAdditionalInfo}
                  onChange={(e) => setShowAdditionalInfo(e.target.checked)}
                  className="h-5 w-5 cursor-pointer rounded border-input accent-[hsl(var(--brand))]"
                />
                <Label htmlFor="showAdditionalInfo" className="cursor-pointer text-[13px] font-medium">
                  Add additional information (optional)
                </Label>
              </div>
              {showAdditionalInfo && (
                <div className="space-y-1.5">
                  <Label htmlFor="additionalInformation" className="sr-only">
                    Additional information
                  </Label>
                  <Textarea
                    id="additionalInformation"
                    placeholder="Any extra details, preferences or requirements..."
                    rows={3}
                    aria-describedby="additionalInformation-help"
                    {...register("additionalInformation")}
                    className="min-h-[88px] w-full resize-y bg-background text-sm"
                  />
                  <p id="additionalInformation-help" className="text-xs text-muted-foreground">
                    Anything else that could help the analysis.
                  </p>
                </div>
              )}
            </div>
          </fieldset>

          <div className="mt-4 space-y-3 lg:mt-auto lg:pt-4">
            {loading && <LoadingPanel />}

            {error && !loading && (
              <div
                role="alert"
                className="rounded-lg border border-red-300 bg-red-50 p-4 dark:border-red-500/40 dark:bg-red-500/10"
              >
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-700 dark:text-red-400" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-red-900 dark:text-red-200">We could not create your results</p>
                    <p className="mt-1 break-words text-sm text-red-800 dark:text-red-300">{error}</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleSubmit(onSubmit)()}
                      className="mt-3 cursor-pointer gap-2"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Try again
                    </Button>
                  </div>
                </div>
              </div>
            )}

            <Button
              type="submit"
              size="default"
              disabled={isSubmitDisabled}
              className={cn(
                "h-11 w-full gap-2 text-sm font-medium transition-colors duration-200",
                isSubmitDisabled && !loading
                  ? "cursor-not-allowed border border-border bg-muted text-foreground disabled:opacity-100"
                  : "cursor-pointer bg-brand text-brand-foreground hover:bg-brand/90 disabled:opacity-80"
              )}
            >
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  Generating...
                </>
              ) : (
                <>
                  {isFormValid ? "Generate Career Assistance" : "Complete the form to generate"}
                  {isFormValid && (
                    <kbd className="ml-2 hidden rounded border border-white/30 px-1.5 py-0.5 font-sans text-[11px] font-medium text-white/90 sm:inline">
                      Ctrl + Enter
                    </kbd>
                  )}
                </>
              )}
            </Button>
          </div>
        </form>

        <ApiKeyModal 
          isOpen={showApiKeyModal} 
          onClose={() => {
            setShowApiKeyModal(false);
            // Refresh the page to ensure API key is properly loaded
            router.refresh();
          }}
          isInvalidKey={error?.toLowerCase().includes('invalid') || error?.toLowerCase().includes('api key')}
        />
      </CardContent>
    </Card>
  );
}
