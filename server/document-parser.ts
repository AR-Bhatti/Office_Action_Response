import fs from "fs/promises";
import path from "path";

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
      return await parsePdf(fileBuffer, filePath);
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

async function parsePdfWithOfficeParser(filePath: string): Promise<ParseResult> {
  try {
    // Dynamic import for officeparser
    const officeparser = await import("officeparser");
    const parseFunc = officeparser.parseOfficeAsync || officeparser.default?.parseOfficeAsync;
    
    if (!parseFunc) {
      throw new Error("parseOfficeAsync not found in officeparser");
    }
    
    const text = await parseFunc(filePath);
    
    if (!text || text.trim().length === 0) {
      return {
        content: "",
        success: false,
        error: "PDF appears to be image-based or empty."
      };
    }
    
    return {
      content: text,
      success: true
    };
  } catch (error) {
    console.error("OfficeParser PDF error:", error);
    return {
      content: "",
      success: false,
      error: "OfficeParser failed"
    };
  }
}

async function parsePdf(buffer: Buffer, filePath?: string): Promise<ParseResult> {
  // Try pdf-parse first
  try {
    const pdfParseModule = await import("pdf-parse");
    const pdfParse = pdfParseModule.default || pdfParseModule;
    
    if (typeof pdfParse === 'function') {
      const data = await pdfParse(buffer);
      
      if (data.text && data.text.trim().length > 50) {
        return {
          content: data.text,
          success: true
        };
      }
    }
  } catch (error) {
    console.error("pdf-parse error, trying fallback:", error);
  }
  
  // Fallback to officeparser if we have the file path
  if (filePath) {
    const officeResult = await parsePdfWithOfficeParser(filePath);
    if (officeResult.success && officeResult.content.trim().length > 50) {
      return officeResult;
    }
  }
  
  // Both methods failed
  return {
    content: "",
    success: false,
    error: "Failed to extract text from PDF. The file may be image-based, corrupted, or password-protected. Try converting to a text-based PDF or uploading a Word document."
  };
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
    
    // Log any warnings
    if (result.messages && result.messages.length > 0) {
      console.log("Mammoth warnings:", result.messages);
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
    const parseFunc = officeparser.parseOfficeAsync || officeparser.default?.parseOfficeAsync;
    
    if (!parseFunc) {
      throw new Error("parseOfficeAsync not found in officeparser");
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
