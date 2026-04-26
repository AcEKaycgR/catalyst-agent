import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Strips HTML tags and collapses whitespace
function stripHtml(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, " ")
    .replace(/<header[^>]*>[\s\S]*?<\/header>/gi, " ")
    .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ").replace(/&#\d+;/g, " ")
    .replace(/\s{2,}/g, "\n")
    .trim();
}

// Extract the most relevant 3000 chars from the page text
// (heuristic: find the chunk that mentions "responsibilities" or "requirements")
function extractJDSection(text: string): string {
  const lower = text.toLowerCase();
  const keywords = ["responsibilities", "requirements", "qualifications", "what you'll do", "what we're looking for", "skills required", "job description"];
  let best = -1;
  for (const kw of keywords) {
    const idx = lower.indexOf(kw);
    if (idx !== -1 && (best === -1 || idx < best)) best = idx;
  }
  const start = best !== -1 ? Math.max(0, best - 200) : 0;
  return text.substring(start, start + 3500);
}

// POST /api/parse-jd  { url: string }
export async function POST(req: Request) {
  try {
    const { url } = await req.json();
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "URL required" }, { status: 400 });
    }

    // Validate URL
    let parsed: URL;
    try { parsed = new URL(url); } catch {
      return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
    }
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return NextResponse.json({ error: "Only HTTP/HTTPS URLs allowed" }, { status: 400 });
    }

    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; Catalyst-Agent/1.0)",
        "Accept": "text/html,application/xhtml+xml,*/*",
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return NextResponse.json({ error: `Could not fetch this URL (${response.status}). Please verify the URL, or simply copy-paste the JD manually.` }, { status: 400 });
    }

    const html = await response.text();
    const text = stripHtml(html);
    const jdText = extractJDSection(text);

    if (jdText.trim().length < 100) {
      return NextResponse.json({ error: "Could not extract job description from this URL. Please verify the URL, or simply copy-paste the JD manually." }, { status: 400 });
    }

    return NextResponse.json({ text: jdText });
  } catch (e: unknown) {
    return NextResponse.json({ error: `Failed to fetch URL. Security policies might block automated access. Please copy-paste the JD manually.` }, { status: 500 });
  }
}
