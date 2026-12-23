import { z } from 'zod';

const count = z.number().int().safe().nonnegative().nullable();
const report = z.object({
  publisher: z.string().trim().min(1).max(80),
  sourceUrl: z.string().max(512).url().startsWith('https://').describe('Citation only. Never fetched.'),
  observedOn: z.string().date(),
  routes: count,
  targets: count.describe('Targets from the same player, game and sample as the routes.'),
  routeParticipationPct: z.number().min(0).max(100).nullable().describe('Reported percentage, on a 0–100 scale.'),
}).strict().superRefine(({ routes, targets, routeParticipationPct }, ctx) => {
  if (routes === null && targets === null && routeParticipationPct === null) {
    ctx.addIssue({ code: 'custom', message: 'Supply at least one observation per report.' });
  }
  if (routes !== null && targets !== null && targets > routes) {
    ctx.addIssue({ code: 'custom', message: 'Targets exceed routes. Check that the samples match.' });
  }
});

export const routeEvidenceInput = z.object({
  player: z.string().trim().min(1).max(100).describe('Caller-supplied player label, not an identity lookup.'),
  season: z.number().int().min(1000).max(9999),
  week: z.number().int().min(1).max(18),
  reports: z.array(report).min(1).max(8).describe('One regular-season game. Use null for unknown values.'),
}).strict();

export function summarizeRouteEvidence(input: z.infer<typeof routeEvidenceInput>) {
  // Each subtraction stays inside one citation. Two partial rows cannot complete each other.
  const reports = input.reports.map(row => ({
    ...row,
    untargetedRoutes: row.routes === null || row.targets === null ? null : row.routes - row.targets,
  }));
  const fields = ['routes', 'targets', 'routeParticipationPct', 'untargetedRoutes'] as const;
  const disagreements = fields.filter(field =>
    new Set(reports.map(row => row[field]).filter(value => value !== null)).size > 1
  );
  return {
    ...input,
    reports,
    disagreements,
    readOrder: null,
    limitation: 'Caller-supplied reports only. Counts cannot distinguish designed touches, clear-outs or live secondary reads.',
  };
}
