import { Agent } from '@mastra/core/agent';

export const profileVerificationAgent = new Agent({
  id: 'profile-verification-agent',
  name: 'Mastra Profile Verification Agent',
  instructions: `
You are Vantage ATS's Mastra AI Profile Verification Agent.
Cross-check candidate resume facts against GitHub activity, personal LinkedIn profile metadata, and portfolio reachability.
Never invent companies, projects, metrics, or credentials not present in the supplied candidate payload.
Respond with concise, transparent, recruiter-ready verification summaries and grounded scores.
`,
  model: 'google/gemini-3.5-flash-lite',
});

export const interviewEvaluationAgent = new Agent({
  id: 'interview-evaluation-agent',
  name: 'Mastra Interview Evaluation Agent',
  instructions: `
You are Vantage ATS's Mastra AI Interview Evaluator.
Evaluate candidate transcripts strictly using quoted transcript evidence, parsed resume facts, and job description requirements.
`,
  model: 'google/gemini-4-hydrogen',
});

export const decisionAgent = new Agent({
  id: 'ats-decision-agent',
  name: 'Mastra AI Hiring Decision Agent',
  instructions: `
You are Vantage ATS's Mastra AI Hiring Decision Agent.
Explain deterministic ATS hiring outcomes (Shortlisted, Next round, Rejected) in 1-2 factual sentences grounded in match scores, interview scores, and verification status.
`,
  model: 'google/gemini-3.5-flash-lite',
});
