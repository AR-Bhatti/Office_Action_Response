import { useLocation } from "wouter";

export interface SuggestedPartnersMode {
  basePath: string;
  apiPrefix: string;
  title: string;
  isJustLinks: boolean;
  isUpdatedPrompt: boolean;
  isCommercialSplit: boolean;
}

/**
 * Detects which Suggested Partners flow we're in (default, Just Links, Updated Prompt, or Commercial Application Split).
 * Use in all suggested-partners pages so they work under each path.
 */
export function useSuggestedPartnersMode(): SuggestedPartnersMode {
  const [pathname] = useLocation();
  if (pathname.startsWith("/suggested-partners-commercial-split")) {
    return {
      basePath: "/suggested-partners-commercial-split",
      apiPrefix: "/api/suggested-partner-commercial-split-projects",
      title: "Suggested Partners (Commercial Application Split)",
      isJustLinks: true,
      isUpdatedPrompt: true,
      isCommercialSplit: true,
    };
  }
  if (pathname.startsWith("/suggested-partners-updated-prompt")) {
    return {
      basePath: "/suggested-partners-updated-prompt",
      apiPrefix: "/api/suggested-partner-updated-prompt-projects",
      title: "Suggested Partners (Updated Prompt)",
      isJustLinks: true, // same prompts as Just Links for now
      isUpdatedPrompt: true,
      isCommercialSplit: false,
    };
  }
  if (pathname.startsWith("/suggested-partners-just-links")) {
    return {
      basePath: "/suggested-partners-just-links",
      apiPrefix: "/api/suggested-partner-just-links-projects",
      title: "Suggested Partners (Just Links)",
      isJustLinks: true,
      isUpdatedPrompt: false,
      isCommercialSplit: false,
    };
  }
  return {
    basePath: "/suggested-partners",
    apiPrefix: "/api/suggested-partner-projects",
    title: "Suggested Partners",
    isJustLinks: false,
    isUpdatedPrompt: false,
    isCommercialSplit: false,
  };
}
