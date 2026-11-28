/** @jest-environment jsdom */
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import RookieBoard from '@/pages/RookieBoard';

const originalFetch = global.fetch;

afterEach(() => {
  cleanup();
  global.fetch = originalFetch;
});

function renderBoard(status: number, payload: unknown) {
  global.fetch = jest.fn(async () => ({
    ok: status === 200,
    status,
    json: async () => payload,
  } as Response));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(React.createElement(QueryClientProvider, { client }, React.createElement(RookieBoard)));
}

test('keeps missing tier distinct from a scored tier on the board and in the drawer', async () => {
  renderBoard(200, {
    season: 2026,
    promoted_artifact_backed: true,
    players: [
      { player_name: 'Graded player', position: 'WR', rank: 1, rookie_rank: 4, rookie_alpha: 67.748, rookie_tier: 'T2' },
      { player_name: 'Ungraded player', position: 'RB', rank: 2, rookie_rank: null, rookie_alpha: null, rookie_tier: null },
    ],
  });
  expect(screen.queryByText('Promoted artifact-backed')).toBeNull();
  const scored = await screen.findByRole('row', { name: /Graded player/ });
  expect(within(scored).getByText('T2')).toBeTruthy();
  expect(within(scored).getByText('67.75')).toBeTruthy();
  expect(screen.getByText('Promoted artifact-backed')).toBeTruthy();

  const ungraded = screen.getByRole('row', { name: /Ungraded player/ });
  expect(within(ungraded).getByLabelText('Tier unavailable')).toBeTruthy();
  fireEvent.click(ungraded);
  expect(screen.getAllByLabelText('Tier unavailable')).toHaveLength(2);
  expect(screen.queryByText(/50 pts/)).toBeNull();
});

test('reports a missing promoted artifact without labelling the unavailable board artifact-backed', async () => {
  renderBoard(404, { error: 'Missing export', code: 'not_found', promoted_artifact_backed: false });
  expect(await screen.findByText('Rookie data is currently unavailable.')).toBeTruthy();
  expect(screen.getByText('Code: not_found (404)')).toBeTruthy();
  expect(screen.queryByText('Promoted artifact-backed')).toBeNull();
});

test.each([
  { athleticism: 83.75, rasV2: null, expectedSort: 'athleticism_score', displayed: '83.75' },
  { athleticism: null, rasV2: 8.2, expectedSort: 'tiber_ras_v2', displayed: '8.20' },
])('athleticism view uses available scores and requests $expectedSort', async ({ athleticism, rasV2, expectedSort, displayed }) => {
  renderBoard(200, {
    season: 2026,
    promoted_artifact_backed: true,
    players: [{ player_name: 'Sample player', position: 'RB', rank: 1, athleticism_score: athleticism, tiber_ras_v2: rasV2 }],
  });
  await screen.findByText('Sample player');
  fireEvent.click(screen.getByRole('button', { name: 'Athleticism' }));
  const row = await screen.findByRole('row', { name: /Sample player/ });
  expect(within(row).getByText(displayed)).toBeTruthy();
  expect(global.fetch).toHaveBeenLastCalledWith(`/api/rookies/2026?sort_by=${expectedSort}`);
  fireEvent.click(screen.getByRole('button', { name: 'RAS v1' }));
  await screen.findByText('Sample player');
  expect(global.fetch).toHaveBeenLastCalledWith('/api/rookies/2026?sort_by=tiber_ras_v1');
});
