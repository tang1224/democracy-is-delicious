import { Hono } from 'hono';
import type { Store } from '../core/store';
import { addCustomPolicy, editCustomPolicy, removeCustomPolicy, currentRoundOf, editNomination, GameError, removeNomination, getResult, getState, nextRound, nominate, recount, second, setLang, setNickname, setOnboarded, setParty, vote } from '../core/game';
import { addRounds } from '../../shared/engine';
import type { ErrorResponse, NominateRequest, VoteRequest } from '../../shared/api';
import type { Lang, NameRef, PartyRef } from '../../shared/content';

export type Env = { store: Store; username: () => Promise<string | null> };

/** Game API; runs in the browser on a localStorage store (src/client/localApi.ts). */
export const makeApi = (env: Env) => {
  const api = new Hono();
  const user = async () => {
    const u = await env.username();
    if (!u) throw new GameError('Please log in to Reddit to vote');
    return u;
  };
  api.onError((err, c) => {
    const message = err instanceof GameError ? err.message : 'Something went wrong';
    if (!(err instanceof GameError)) console.error(err);
    return c.json<ErrorResponse>({ status: 'error', message }, err instanceof GameError ? 400 : 500);
  });
  const cur = async (u: string) => currentRoundOf(env.store, u);
  api.get('/state', async (c) => c.json(await getState(env.store, (await env.username()) ?? 'guest')));
  api.post('/vote', async (c) => {
    const b = await c.req.json<VoteRequest>();
    const u = await user();
    return c.json(await vote(env.store, u, await cur(u), b.candidate, b.policies));
  });
  api.post('/nominate/edit', async (c) => {
    const b = await c.req.json<{ id: string; species: string; name: NameRef }>();
    await editNomination(env.store, await user(), b.id, b.species, b.name);
    return c.json({ ok: true });
  });
  api.post('/nominate/remove', async (c) => {
    await removeNomination(env.store, await user(), (await c.req.json<{ id: string }>()).id);
    return c.json({ ok: true });
  });
  api.post('/next', async (c) => c.json(await nextRound(env.store, await user())));
  api.post('/party', async (c) => {
    await setParty(env.store, await user(), await c.req.json<PartyRef>());
    return c.json({ ok: true });
  });
  api.post('/lang', async (c) => {
    await setLang(env.store, await user(), (await c.req.json<{ lang: Lang }>()).lang);
    return c.json({ ok: true });
  });
  api.post('/onboarded', async (c) => {
    await setOnboarded(env.store, await user());
    return c.json({ ok: true });
  });
  api.post('/nickname', async (c) => {
    const b = await c.req.json<{ candidate: string; name: NameRef | null }>();
    const u = await user();
    await setNickname(env.store, u, await cur(u), b.candidate, b.name);
    return c.json({ ok: true });
  });
  api.post('/nominate', async (c) => {
    const b = await c.req.json<NominateRequest>();
    return c.json({ key: await nominate(env.store, await user(), b.species, b.name) });
  });
  api.post('/second', async (c) => {
    const u = await user();
    await second(env.store, u, await cur(u), (await c.req.json<{ key: string }>()).key);
    return c.json({ ok: true });
  });
  // recount the round I just voted in (or, if I already moved on and haven't voted yet, the previous one)
  api.post('/recount', async (c) => {
    const u = await user();
    const r = await cur(u);
    return c.json(await recount(env.store, u, (await getResult(env.store, r)) ? r : addRounds(r, -1)));
  });
  api.post('/policies', async (c) => {
    await addCustomPolicy(env.store, (await c.req.json<{ text: string }>()).text);
    return c.json({ ok: true });
  });
  api.post('/policies/edit', async (c) => {
    const b = await c.req.json<{ id: string; text: string }>();
    await editCustomPolicy(env.store, b.id, b.text);
    return c.json({ ok: true });
  });
  api.post('/policies/remove', async (c) => {
    await removeCustomPolicy(env.store, (await c.req.json<{ id: string }>()).id);
    return c.json({ ok: true });
  });
  return api;
};
