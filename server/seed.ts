import { db } from "./db";
import { projects, files, inventionAnalysis, concepts, priorArtReferences, priorArtMatrix, claimDrafts } from "@shared/schema";
import { eq } from "drizzle-orm";

export async function seedDatabase() {
  // Check if we already have projects
  const existingProjects = await db.select().from(projects);
  if (existingProjects.length > 0) {
    // Repair step values for demo projects that may have been modified by tests
    const project1 = existingProjects.find(p => p.name === "Vibration Dampening System");
    if (project1 && project1.currentStep !== 5) {
      await db.update(projects).set({ currentStep: 5 }).where(eq(projects.id, project1.id));
      console.log("Repaired Vibration Dampening System step to 5");
    }
    
    const project2 = existingProjects.find(p => p.name === "Smart Irrigation Controller");
    if (project2 && project2.currentStep !== 2) {
      await db.update(projects).set({ currentStep: 2 }).where(eq(projects.id, project2.id));
      console.log("Repaired Smart Irrigation Controller step to 2");
    }
    
    console.log("Database already seeded, checked for step repairs...");
    return;
  }

  console.log("Seeding database with example data...");

  // Create sample project 1 - Complete project at final step
  const [project1] = await db.insert(projects).values({
    name: "Vibration Dampening System",
    currentStep: 5,
    wantsPriorArt: true,
    claimBreadth: "medium",
  }).returning();

  // Add analysis
  await db.insert(inventionAnalysis).values({
    projectId: project1.id,
    summary: "This invention relates to a novel vibration dampening system designed for high-speed industrial machinery. The system incorporates a unique combination of helical spring dampeners made from titanium alloy, providing superior vibration absorption while maintaining structural integrity under extreme conditions. The bolt fastening mechanism allows for easy installation and maintenance without specialized tools.",
    problem: "Traditional vibration dampening systems in industrial machinery suffer from premature wear, inconsistent performance under varying loads, and complex installation requirements. These issues lead to increased maintenance costs, production downtime, and potential safety hazards. Current solutions often require complete machine shutdown for maintenance and replacement.",
  });

  // Add concepts for project 1
  const concept1 = await db.insert(concepts).values({
    projectId: project1.id,
    title: "Helical Spring Dampener",
    description: "A specially designed helical spring configuration optimized for vibration absorption across multiple frequency ranges",
    selected: true,
    order: 0,
  }).returning();

  const concept2 = await db.insert(concepts).values({
    projectId: project1.id,
    title: "Titanium Alloy Composition",
    description: "Springs manufactured from a proprietary titanium alloy blend providing enhanced durability and weight reduction",
    selected: true,
    order: 1,
  }).returning();

  const concept3 = await db.insert(concepts).values({
    projectId: project1.id,
    title: "Bolt Fastening Mechanism",
    description: "A secure mounting system using specialized bolts for tool-free installation and maintenance",
    selected: true,
    order: 2,
  }).returning();

  // Add prior art references
  const ref1 = await db.insert(priorArtReferences).values({
    projectId: project1.id,
    referenceType: "patent",
    referenceId: "US-9876543-B2",
    title: "Vibration Dampening System",
    description: "A vibration dampening system using spring mechanisms for industrial applications",
    selected: true,
  }).returning();

  const ref2 = await db.insert(priorArtReferences).values({
    projectId: project1.id,
    referenceType: "patent",
    referenceId: "US-1234567-A",
    title: "Fastening Means for Elastic Objects",
    description: "Methods and apparatus for securing elastic components in mechanical assemblies",
    selected: true,
  }).returning();

  const ref3 = await db.insert(priorArtReferences).values({
    projectId: project1.id,
    referenceType: "article",
    referenceId: "NPL-Journal-2023",
    title: "High Temp Alloys in Industrial Machinery",
    description: "Academic research on titanium alloy applications in high-temperature industrial environments",
    selected: true,
  }).returning();

  // Add prior art matrix entries
  await db.insert(priorArtMatrix).values([
    { projectId: project1.id, referenceId: ref1[0].id, conceptId: concept1[0].id, status: "taught", explanation: "Explicitly describes helical spring dampening" },
    { projectId: project1.id, referenceId: ref1[0].id, conceptId: concept2[0].id, status: "not_taught", explanation: "Does not mention titanium alloy composition" },
    { projectId: project1.id, referenceId: ref1[0].id, conceptId: concept3[0].id, status: "taught", explanation: "Describes bolt fastening for mounting" },
    { projectId: project1.id, referenceId: ref2[0].id, conceptId: concept1[0].id, status: "not_taught", explanation: "Does not discuss spring dampening" },
    { projectId: project1.id, referenceId: ref2[0].id, conceptId: concept2[0].id, status: "not_taught", explanation: "No mention of titanium alloys" },
    { projectId: project1.id, referenceId: ref2[0].id, conceptId: concept3[0].id, status: "taught", explanation: "Describes fastening mechanisms for elastic objects" },
    { projectId: project1.id, referenceId: ref3[0].id, conceptId: concept1[0].id, status: "taught", explanation: "Discusses spring applications in machinery" },
    { projectId: project1.id, referenceId: ref3[0].id, conceptId: concept2[0].id, status: "partially_taught", explanation: "Mentions titanium alloys but in different context" },
    { projectId: project1.id, referenceId: ref3[0].id, conceptId: concept3[0].id, status: "not_taught", explanation: "No discussion of fastening mechanisms" },
  ]);

  // Add claim draft
  await db.insert(claimDrafts).values({
    projectId: project1.id,
    claimText: `1. A vibration dampening system for industrial machinery, comprising:
   a helical spring dampener configured to absorb vibrations across multiple frequency ranges, the helical spring dampener comprising one or more coiled springs arranged in a helical configuration;
   wherein the helical spring dampener is formed from a titanium alloy composition, the titanium alloy composition providing enhanced durability and reduced weight compared to conventional steel springs;
   a bolt fastening mechanism operatively connected to the helical spring dampener, the bolt fastening mechanism comprising:
      a plurality of threaded bolts configured for tool-free installation;
      corresponding threaded receptacles formed in a mounting surface; and
      a locking feature preventing unintended loosening during operation;
   wherein the bolt fastening mechanism allows for installation and maintenance of the helical spring dampener without requiring specialized tools or complete machine shutdown.`,
    version: 1,
    breadth: "medium",
    selectedConceptIds: `${concept1[0].id},${concept2[0].id},${concept3[0].id}`,
    recommendation: "This claim provides a balanced scope covering all three core concepts. The combination of helical spring design, titanium alloy composition, and tool-free fastening mechanism creates a novel combination not found in the prior art.",
  });

  // Create sample project 2 - In progress at step 2
  const [project2] = await db.insert(projects).values({
    name: "Smart Irrigation Controller",
    currentStep: 2,
    wantsPriorArt: false,
    claimBreadth: "broad",
  }).returning();

  await db.insert(inventionAnalysis).values({
    projectId: project2.id,
    summary: "An intelligent irrigation system that uses machine learning algorithms to optimize water usage based on soil moisture sensors, weather forecasts, and plant-specific requirements.",
    problem: "Current irrigation systems waste significant water resources by following fixed schedules that don't account for actual soil conditions, weather patterns, or plant needs.",
  });

  await db.insert(concepts).values([
    { projectId: project2.id, title: "ML-Based Water Optimization", description: "Machine learning algorithms that analyze multiple data sources to determine optimal watering schedules", selected: true, order: 0 },
    { projectId: project2.id, title: "Multi-Sensor Integration", description: "Integration of soil moisture, temperature, and humidity sensors with weather API data", selected: true, order: 1 },
    { projectId: project2.id, title: "Plant Profile Database", description: "Comprehensive database of plant species with specific water requirements and growth stages", selected: true, order: 2 },
  ]);

  // Create sample project 3 - Just started at step 1
  await db.insert(projects).values({
    name: "Biodegradable Packaging Material",
    currentStep: 1,
    wantsPriorArt: false,
  });

  console.log("Database seeded successfully!");
}
