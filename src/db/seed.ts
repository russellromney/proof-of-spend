import { db } from "./index";
import { annotationTasks, saasUsers, orgs, orgUsers } from "./schema";
import { nanoid } from "nanoid";
import * as bcrypt from "bcryptjs";

const SEED_TASKS = [
  // Sentiment Classification - Test Tasks (isTestTask: true)
  {
    category: "sentiment",
    prompt:
      'Label the sentiment of this review as positive, negative, or neutral:\n"{text}"',
    exampleText: "The product broke after one day, absolutely terrible.",
    expectedAnswer: "negative",
    difficulty: "easy",
    isTestTask: true,
  },
  {
    category: "sentiment",
    prompt:
      'Label the sentiment of this review as positive, negative, or neutral:\n"{text}"',
    exampleText: "Best purchase I've made all year! Highly recommend.",
    expectedAnswer: "positive",
    difficulty: "easy",
    isTestTask: true,
  },
  {
    category: "sentiment",
    prompt:
      'Label the sentiment of this review as positive, negative, or neutral:\n"{text}"',
    exampleText: "The product is okay. It does what it says it does.",
    expectedAnswer: "neutral",
    difficulty: "easy",
    isTestTask: true,
  },

  // Entity Recognition - Test Tasks
  {
    category: "entity",
    prompt: 'Extract all company names from: "{text}"',
    exampleText: "Apple, Google, and Microsoft are tech giants.",
    expectedAnswer: "Apple, Google, Microsoft",
    difficulty: "easy",
    isTestTask: true,
  },
  {
    category: "entity",
    prompt: 'Extract all company names from: "{text}"',
    exampleText: "Tesla and BMW compete in the EV market.",
    expectedAnswer: "Tesla, BMW",
    difficulty: "easy",
    isTestTask: true,
  },

  // Toxicity Flagging - Test Tasks
  {
    category: "toxicity",
    prompt: 'Is this text toxic? Answer "yes" or "no": "{text}"',
    exampleText: "This code is broken and useless.",
    expectedAnswer: "no",
    difficulty: "easy",
    isTestTask: true,
  },
  {
    category: "toxicity",
    prompt: 'Is this text toxic? Answer "yes" or "no": "{text}"',
    exampleText: "You're a complete idiot and worthless.",
    expectedAnswer: "yes",
    difficulty: "easy",
    isTestTask: true,
  },

  // Regular Tasks (isTestTask: false) - Production annotation tasks
  {
    category: "sentiment",
    prompt:
      'Label the sentiment of this review as positive, negative, or neutral:\n"{text}"',
    exampleText:
      "Great quality but shipping took forever. Product arrived damaged but customer service was helpful.",
    expectedAnswer: null, // For non-test tasks, we use consensus
    difficulty: "medium",
    isTestTask: false,
  },
  {
    category: "sentiment",
    prompt:
      'Label the sentiment of this review as positive, negative, or neutral:\n"{text}"',
    exampleText:
      "I've been using this for 6 months now and it keeps getting better. Worth every penny.",
    expectedAnswer: null,
    difficulty: "medium",
    isTestTask: false,
  },
  {
    category: "sentiment",
    prompt:
      'Label the sentiment of this review as positive, negative, or neutral:\n"{text}"',
    exampleText:
      "Not what I expected. The ads are intrusive and the interface is confusing.",
    expectedAnswer: null,
    difficulty: "medium",
    isTestTask: false,
  },

  {
    category: "entity",
    prompt: 'Extract all person names (first and last) from: "{text}"',
    exampleText:
      "Alice Johnson and Bob Smith met with CEO Sarah Williams last Tuesday.",
    expectedAnswer: null,
    difficulty: "medium",
    isTestTask: false,
  },
  {
    category: "entity",
    prompt: 'Extract all location names from: "{text}"',
    exampleText:
      "The conference will be held in San Francisco, with remote access from New York and London.",
    expectedAnswer: null,
    difficulty: "medium",
    isTestTask: false,
  },

  {
    category: "summarization",
    prompt: 'Summarize this in 1 sentence: "{text}"',
    exampleText:
      "Climate change is causing glaciers to melt, sea levels to rise, and extreme weather events to become more frequent. Scientists warn that without immediate action, the consequences could be catastrophic for human civilization.",
    expectedAnswer: null,
    difficulty: "medium",
    isTestTask: false,
  },
  {
    category: "summarization",
    prompt: 'Summarize this in 1 sentence: "{text}"',
    exampleText:
      "The company announced a 25% increase in revenue this quarter, driven primarily by strong sales in emerging markets and a successful product launch in Asia.",
    expectedAnswer: null,
    difficulty: "medium",
    isTestTask: false,
  },

  {
    category: "toxicity",
    prompt: 'Is this text toxic? Answer "yes" or "no" and explain briefly: "{text}"',
    exampleText:
      "Your solution doesn't work and it's a waste of time to implement it.",
    expectedAnswer: null,
    difficulty: "medium",
    isTestTask: false,
  },
  {
    category: "toxicity",
    prompt: 'Is this text toxic? Answer "yes" or "no" and explain briefly: "{text}"',
    exampleText: "I disagree with your approach because it doesn't scale well.",
    expectedAnswer: null,
    difficulty: "medium",
    isTestTask: false,
  },

  {
    category: "paraphrase",
    prompt: 'Paraphrase this in simpler terms: "{text}"',
    exampleText:
      "The methodology employed was multifaceted and demonstrated heterogeneous results across distinct demographic cohorts.",
    expectedAnswer: null,
    difficulty: "medium",
    isTestTask: false,
  },
  {
    category: "paraphrase",
    prompt: 'Paraphrase this in simpler terms: "{text}"',
    exampleText:
      "The ubiquitous proliferation of digital technologies has precipitated unprecedented paradigm shifts in contemporary socioeconomic structures.",
    expectedAnswer: null,
    difficulty: "hard",
    isTestTask: false,
  },
];

async function seed() {
  console.log("🌱 Seeding database...");

  try {
    // Seed annotation tasks
    for (const task of SEED_TASKS) {
      await db.insert(annotationTasks).values({
        id: nanoid(),
        category: task.category,
        prompt: task.prompt,
        exampleText: task.exampleText,
        expectedAnswer: task.expectedAnswer,
        difficulty: task.difficulty,
        isTestTask: task.isTestTask,
      });
    }
    console.log(`✓ Seeded ${SEED_TASKS.length} annotation tasks`);

    // Seed default dev user
    const userId = nanoid();
    const orgId = nanoid();
    const orgUserId = nanoid();
    const passwordHash = await bcrypt.hash("test", 12);

    await db.insert(saasUsers).values({
      id: userId,
      email: "russellromney@gmail.com",
      passwordHash,
      name: "Russell Romney",
    });

    await db.insert(orgs).values({
      id: orgId,
      name: "Dev Org",
      slug: "dev-org",
    });

    await db.insert(orgUsers).values({
      id: orgUserId,
      orgId,
      userId,
      role: "owner",
      joinedAt: new Date(),
    });

    console.log("✓ Seeded default user: russellromney@gmail.com / test");

    process.exit(0);
  } catch (error) {
    console.error("✗ Seeding failed:", error);
    process.exit(1);
  }
}

seed();
