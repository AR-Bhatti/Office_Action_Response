import fs from "fs/promises";
import path from "path";
import pdfParse from "pdf-parse";

export interface ParseResult {
  content: string;
  success: boolean;
  error?: string;
}

/**
 * Extract text content from various document types
 */
export async function parseDocument(filePath: string, mimeType: string): Promise<ParseResult> {
  try {
    const fileBuffer = await fs.readFile(filePath);
    
    // PDF files
    if (mimeType === "application/pdf" || filePath.toLowerCase().endsWith(".pdf")) {
      return await parsePdf(fileBuffer);
    }
    
    // Word documents (.docx)
    if (
      mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      filePath.toLowerCase().endsWith(".docx")
    ) {
      return await parseDocx(fileBuffer);
    }
    
    // Old Word documents (.doc) - limited support
    if (
      mimeType === "application/msword" ||
      filePath.toLowerCase().endsWith(".doc")
    ) {
      return {
        content: "",
        success: false,
        error: "Old .doc format not fully supported. Please convert to .docx for best results."
      };
    }
    
    // PowerPoint files - extract readable content
    if (
      mimeType === "application/vnd.openxmlformats-officedocument.presentationml.presentation" ||
      mimeType === "application/vnd.ms-powerpoint" ||
      filePath.toLowerCase().endsWith(".pptx") ||
      filePath.toLowerCase().endsWith(".ppt")
    ) {
      return await parsePowerPoint(filePath);
    }
    
    // Plain text files
    if (
      mimeType.includes("text") ||
      filePath.toLowerCase().endsWith(".txt") ||
      filePath.toLowerCase().endsWith(".md") ||
      filePath.toLowerCase().endsWith(".rtf")
    ) {
      const content = fileBuffer.toString("utf-8");
      return { content, success: true };
    }
    
    // Unknown file type
    return {
      content: `[Unsupported file type: ${path.basename(filePath)}]\nPlease upload PDF, Word (.docx), or text files for best results.`,
      success: false,
      error: `Unsupported file type: ${mimeType}`
    };
  } catch (error) {
    console.error(`Error parsing document ${filePath}:`, error);
    return {
      content: "",
      success: false,
      error: error instanceof Error ? error.message : "Unknown parsing error"
    };
  }
}

// Sanitize text for PostgreSQL - remove null bytes and other problematic characters
function sanitizeText(text: string): string {
  return text
    .replace(/\x00/g, '') // Remove null bytes
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '') // Remove other control characters except tab, newline, carriage return
    .trim();
}

async function parsePdf(buffer: Buffer): Promise<ParseResult> {
  try {
    const data = await pdfParse(buffer);
    
    if (data.text && data.text.trim().length > 20) {
      const sanitized = sanitizeText(data.text);
      return {
        content: sanitized,
        success: true
      };
    }
    
    return {
      content: "",
      success: false,
      error: "PDF appears to be image-based or empty. Please provide a text-based PDF."
    };
  } catch (error) {
    console.error("pdf-parse error:", error);
    return {
      content: "",
      success: false,
      error: "Failed to extract text from PDF. The file may be image-based, corrupted, or password-protected."
    };
  }
}

async function parseDocx(buffer: Buffer): Promise<ParseResult> {
  try {
    const mammoth = await import("mammoth");
    const extractFunc = mammoth.extractRawText || mammoth.default?.extractRawText;
    
    if (!extractFunc) {
      throw new Error("extractRawText not found in mammoth");
    }
    
    const result = await extractFunc({ buffer });
    
    if (!result.value || result.value.trim().length === 0) {
      return {
        content: "",
        success: false,
        error: "Word document appears to be empty."
      };
    }
    
    return {
      content: result.value,
      success: true
    };
  } catch (error) {
    console.error("DOCX parsing error:", error);
    return {
      content: "",
      success: false,
      error: "Failed to parse Word document. The file may be corrupted."
    };
  }
}

async function parsePowerPoint(filePath: string): Promise<ParseResult> {
  try {
    const officeparser = await import("officeparser");
    const api = officeparser as unknown as {
      parseOfficeAsync?: (path: string) => Promise<string>;
      parseOffice?: (path: string) => Promise<unknown>;
    };
    const parseFunc = api.parseOfficeAsync;
    
    if (!parseFunc) {
      // Newer officeparser returns AST; try parseOffice and extract text if needed
      const parseOffice = (officeparser as unknown as { parseOffice?: (path: string) => Promise<unknown> }).parseOffice;
      if (!parseOffice) throw new Error("parseOfficeAsync/parseOffice not found in officeparser");
      const result = await parseOffice(filePath);
      const text = typeof result === "string" ? result : (result && typeof (result as { text?: string }).text === "string" ? (result as { text: string }).text : "");
      if (!text || text.trim().length === 0) {
        return { content: "", success: false, error: "PowerPoint presentation appears to be empty or image-only." };
      }
      return { content: text, success: true };
    }
    
    const text = await parseFunc(filePath);
    
    if (!text || text.trim().length === 0) {
      return {
        content: "",
        success: false,
        error: "PowerPoint presentation appears to be empty or image-only."
      };
    }
    
    return {
      content: text,
      success: true
    };
  } catch (error) {
    console.error("PowerPoint parsing error:", error);
    return {
      content: "",
      success: false,
      error: "Failed to parse PowerPoint. The file may be corrupted or in an older format."
    };
  }
}
