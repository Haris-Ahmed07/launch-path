import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { extractText, getDocumentProxy } from "unpdf";

// "latest" alias tracks Google's current Flash-Lite model, so a model retirement
// does not break the app again. Override with GEMINI_MODEL if needed.
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
// Used once when the main model answers 503 (Google "high demand" spikes).
const GEMINI_FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";

const OVERLOAD_RETRY_DELAY_MS = 1500;

const isOverloadedError = (error: unknown): boolean =>
  error instanceof Error && /\b503\b|high demand|overloaded/i.test(error.message);

type GeminiModel = ReturnType<GoogleGenerativeAI["getGenerativeModel"]>;

// Google returns 503 during demand spikes. Try each model in turn, waiting
// briefly between attempts; any other error is thrown at once.
async function generateWithRetry(models: GeminiModel[], prompt: string) {
  let lastError: unknown;
  for (let index = 0; index < models.length; index++) {
    const candidate = models[index];
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, OVERLOAD_RETRY_DELAY_MS));
    try {
      return await candidate.generateContent(prompt);
    } catch (error) {
      if (!isOverloadedError(error)) throw error;
      lastError = error;
    }
  }
  throw lastError;
}

export async function POST(req: NextRequest) {
  try {
    // A visitor's own key (x-api-key) wins; otherwise use the server key.
    // The server key never leaves the server.
    const apiKey = req.headers.get('x-api-key')?.trim() || process.env.GOOGLE_API_KEY;

    // If we still don't have a valid API key, return an error
    if (!apiKey) {
      return NextResponse.json(
        { 
          error: "API key is required",
          requiresApiKey: true
        },
        { status: 401 }
      );
    }

    // Get the content type
    const contentType = req.headers.get('content-type') || '';
    let resumeFile: File;
    let jobTitle: string;
    let jobDescription: string;
    let additionalInformation: string | undefined = undefined;

    try {
      if (contentType.includes('multipart/form-data')) {
        // Handle multipart form data
        const formData = await req.formData();
        const file = formData.get("resume") as unknown as File;
        
        if (!file) {
          throw new Error('No file uploaded');
        }
        
        // Convert to a proper File object
        const fileBuffer = await file.arrayBuffer();
        resumeFile = new File([fileBuffer], file.name || 'resume.pdf', { type: file.type || 'application/pdf' });
jobTitle = formData.get("jobTitle") as string;
        jobDescription = formData.get("jobDescription") as string;
        additionalInformation = formData.get("additionalInformation") as string | undefined;
      } else if (contentType.includes('application/json')) {
        // Handle JSON data
        const body = await req.json();
        
        // If we have a base64 file in the JSON, convert it to a File object
        if (body.resume && body.resume.data && body.resume.name) {
          const base64Data = body.resume.data.split(',')[1] || body.resume.data;
          const byteCharacters = atob(base64Data);
          const byteNumbers = new Array(byteCharacters.length);
          for (let i = 0; i < byteCharacters.length; i++) {
            byteNumbers[i] = byteCharacters.charCodeAt(i);
          }
          const byteArray = new Uint8Array(byteNumbers);
          resumeFile = new File(
            [byteArray], 
            body.resume.name || 'resume.pdf', 
            { type: body.resume.type || 'application/pdf' }
          );
        } else {
          throw new Error('Invalid file data in request');
        }
        
jobTitle = body.jobTitle;
        jobDescription = body.jobDescription;
        additionalInformation = body.additionalInformation;
      } else {
        return NextResponse.json(
          { error: 'Unsupported content type. Please use multipart/form-data or application/json' },
          { status: 400 }
        );
      }
    } catch (error) {
      console.error('Error parsing request:', error);
      return NextResponse.json(
        { error: error instanceof Error ? error.message : 'Failed to parse request' },
        { status: 400 }
      );
    }

    // Validate required fields
    if (!resumeFile || !jobTitle || !jobDescription) {
      return NextResponse.json(
        { error: "Resume, job title, and job description are required" },
        { status: 400 }
      );
    }

    // Validate file type
    if (resumeFile.type !== "application/pdf") {
      return NextResponse.json(
        { error: "Only PDF files are allowed" },
        { status: 400 }
      );
    }

    // Validate file size (5MB limit)
    if (resumeFile.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File size must be less than 5MB" },
        { status: 400 }
      );
    }

    // Parse PDF
    let pdfText: string;
    try {
      const buffer = await resumeFile.arrayBuffer();
      // unpdf wraps a current pdf.js build; pdf-parse's old pdf.js failed at random
      // inside the Next server ("bad XRef entry") on the same file.
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const { text } = await extractText(pdf, { mergePages: true });
      pdfText = text;

      if (!pdfText || pdfText.trim().length < 10) {
        return NextResponse.json(
          { error: "Could not extract text from PDF. Please ensure the PDF contains readable text." },
          { status: 400 }
        );
      }
    } catch (pdfError) {
      console.error("PDF parsing error:", pdfError);
      return NextResponse.json(
        { error: "Failed to parse PDF file. Please ensure it's a valid PDF." },
        { status: 400 }
      );
    }

    // Initialize Gemini AI with the provided API key
    const genAI = new GoogleGenerativeAI(apiKey);
    // JSON mode makes Gemini return parseable JSON with every requested key.
    const generationConfig = { responseMimeType: "application/json" };
    const model = genAI.getGenerativeModel({ model: GEMINI_MODEL, generationConfig });

    // Create detailed prompt
    const additionalBlock = additionalInformation
      ? `Additional information from the candidate:\n${additionalInformation.slice(0, 1000)}\n`
      : "";

    const prompt = `
You help one job seeker apply for one specific job. Read their resume and the job post, then write the material below.

Return ONLY one valid JSON object in the exact shape shown at the end, with ALL six top-level keys filled: cover_letter, learning_roadmap, study_notes, youtube_links, resume_analysis, interview_questions. No markdown fences, no text before or after it.

Resume:
${pdfText.slice(0, 8000)}

Job title: ${jobTitle}

Job description:
${jobDescription.slice(0, 3000)}

${additionalBlock}
WRITING STYLE (applies to every field):
- Write like an experienced human mentor talking to this person. Plain, direct, specific.
- Base everything on THIS resume and THIS job. Name real skills, tools and projects from them.
- No emoji. No hype or filler words such as "embark", "journey", "unlock", "leverage", "elevate", "delve", "dynamic", "passionate", "cutting-edge", "seamless", "comprehensive", "mastery", "dream job".
- Short sentences. Do not invent facts, numbers, employers or projects that are not in the resume.

cover_letter:
- 200 to 300 words, 3 or 4 short paragraphs, first person.
- Open with the role and one concrete reason the candidate fits. Do not open with "I am writing to express my interest".
- Mention only skills and projects that are in the resume AND relevant to the job. If the resume shows a project URL, put it in parentheses after the project name.
- Do not mention skills the resume lacks, or where the job was advertised. No placeholders or brackets.
- End with a short thank-you line, then "Sincerely," and the candidate's full name exactly as written in the resume, each on its own line. Add the email, phone and links on separate lines only if they appear in the resume.

learning_roadmap (a markdown string):
- A practical plan to close the gaps between this resume and this job. Length depends on the gaps: 4 to 12 weeks.
- Use "## Week 1-2: <goal>" style headings, 3 to 6 phases in total.
- Under each phase: 2 to 4 bullets of what to learn (each tied to a gap or a skill the job asks for), then one line "**Build:** <a small, concrete project that proves the skill>".
- Finish with "## How you will know you are ready" and 3 checkable bullets.
- No tables, no emoji, no KPIs, no daily schedules, no generic topics that the job does not need.

study_notes: 4 to 8 short markdown bullets with the key concepts to revise for this job, each one sentence.

youtube_links: 4 to 6 items for the most important gaps. Each url is a YouTube search: https://www.youtube.com/results?search_query=<url-encoded topic>. The title is the plain topic.

resume_analysis:
- score: a number from 0 to 100 for how well the resume matches the job. Be honest and calibrated.
- missing_skills: skills the job asks for that the resume does not show (short names).
- areas_for_improvement: 3 to 6 specific edits to the resume, for example "Add numbers to the X project: users, speed, size".
- feedback: 3 to 5 sentences. What already matches, what is missing, what to fix first.

interview_questions: 3 to 5 questions in each list. Make them specific to this job and to the candidate's own projects (for example "In <project from the resume>, why did you choose <tool>?"). system_design_questions must match the seniority of the role.

JSON shape:
{
  "cover_letter": "string",
  "learning_roadmap": "markdown string",
  "study_notes": "markdown string",
  "youtube_links": [{ "title": "string", "url": "string" }],
  "resume_analysis": {
    "missing_skills": ["string"],
    "areas_for_improvement": ["string"],
    "score": 0,
    "feedback": "string"
  },
  "interview_questions": {
    "technical_questions": ["string"],
    "behavioral_questions": ["string"],
    "system_design_questions": ["string"],
    "job_specific_questions": ["string"]
  }
}`;

    // Generate content with Gemini
    let result;
    try {
      result = await generateWithRetry(
        [model, genAI.getGenerativeModel({ model: GEMINI_FALLBACK_MODEL, generationConfig }), model],
        prompt
      );
      const responseText = result.response.text();
      
      // Extract JSON from response
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        console.error("No JSON found in response:", responseText);
        return NextResponse.json(
          { error: "Invalid response format from AI service" },
          { status: 500 }
        );
      }

      const jsonResponse = JSON.parse(jsonMatch[0]);

      // Validate response structure
      if (!jsonResponse.cover_letter || !jsonResponse.learning_roadmap || 
          !jsonResponse.study_notes || !Array.isArray(jsonResponse.youtube_links)) {
        return NextResponse.json(
          { error: "Incomplete response from AI service" },
          { status: 500 }
        );
      }

      return NextResponse.json(jsonResponse);

    } catch (aiError: any) {
      console.error("AI generation error:", aiError);
      
      // Handle quota exceeded errors
      if (aiError.status === 429 || 
          aiError.message?.includes('429') || 
          aiError.message?.includes('quota') || 
          aiError.message?.includes('Quota')) {
        return NextResponse.json(
          { 
            error: "Daily free tier quota exceeded. Please try again tomorrow or upgrade your plan.",
            type: "QUOTA_EXCEEDED",
            details: "You've reached the free tier limit for the Gemini API.",
            documentation: "https://ai.google.dev/gemini-api/docs/rate-limits"
          },
          { 
            status: 429,
            headers: {
              'Retry-After': '86400', // 24 hours in seconds
              'Content-Type': 'application/json'
            }
          }
        );
      }
      
      // Handle invalid API key
      if (aiError.status === 401 || aiError.status === 403 ||
          aiError.message?.includes("API_KEY") || aiError.message?.includes("API key")) {
        return NextResponse.json(
          {
            error: "The Gemini API key is invalid or not allowed. Please add your own key.",
            type: "INVALID_API_KEY",
            requiresApiKey: true
          },
          { status: 401 }
        );
      }
      
      if (isOverloadedError(aiError)) {
        return NextResponse.json(
          {
            error: "Google's AI service is busy right now. Please try again in a minute.",
            type: "AI_SERVICE_BUSY"
          },
          { status: 503, headers: { 'Retry-After': '60' } }
        );
      }

      // Handle other AI service errors
      return NextResponse.json(
        { 
          error: aiError.message || "Failed to generate content. Please try again.",
          type: "AI_SERVICE_ERROR"
        },
        { status: 500 }
      );
    }

  } catch (error: any) {
    console.error("Server error:", error);
    return NextResponse.json(
      { 
        error: error.message || "Internal server error",
        type: "SERVER_ERROR"
      },
      { status: 500 }
    );
  }
}