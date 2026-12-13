import { Mastra } from '@mastra/core';
import {
  decisionAgent,
  interviewEvaluationAgent,
  profileVerificationAgent,
} from './agents';

export const mastra = new Mastra({
  agents: {
    profileVerificationAgent,
    interviewEvaluationAgent,
    decisionAgent,
  },
});

export { decisionAgent, interviewEvaluationAgent, profileVerificationAgent };
