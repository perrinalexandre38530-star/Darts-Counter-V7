import type {OnlinePeriod} from './challengeOnlinePeriods';
import { supabase } from './supabaseClient';

const CHALLENGE_API_BASE = (() => {
  if (typeof window === 'undefined') return '/api/challenge/leaderboard';
  const host = String(window.location.hostname || '').toLowerCase();
  const protocol = String(window.location.protocol || '').toLowerCase();
  const native = host === 'localhost' || host === '127.0.0.1' || protocol === 'capacitor:';
  return native
    ? 'https://multisports-scoring.pages.dev/api/challenge/leaderboard'
    : '/api/challenge/leaderboard';
})();

const TIMEOUT_MS = 12_000;

export type ChallengeCloudResult<T> = {
  available: boolean;
  data: T | null;
  status: number;
  code?: string;
};

async function accessToken(): Promise<string> {
  try {
    const { data } = await supabase.auth.getSession();
    return String(data?.session?.access_token || '').trim();
  } catch {
    return '';
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<ChallengeCloudResult<T>> {
  const token = await accessToken();
  if (!token) return { available: false, data: null, status: 401, code: 'AUTH_REQUIRED' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${CHALLENGE_API_BASE}${path}`, {
      ...init,
      headers: {
        accept: 'application/json',
        ...(init.body ? { 'content-type': 'application/json' } : {}),
        authorization: `Bearer ${token}`,
        ...(init.headers || {}),
      },
      signal: controller.signal,
    });
    const payload: any = await response.json().catch(() => null);
    const code = String(payload?.code || '');
    const unavailable = response.status === 404
      || response.status === 503
      || code === 'challenge_d1_not_configured'
      || code === 'challenge_r2_not_configured'
      || code === 'challenge_cloud_not_ready';
    if (unavailable) return { available: false, data: null, status: response.status, code };
    if (!response.ok) {
      const error: any = new Error(String(payload?.error || payload?.message || `Challenge Cloud HTTP ${response.status}`));
      error.status = response.status;
      error.code = code;
      throw error;
    }
    return { available: true, data: payload as T, status: response.status, code };
  } catch (error: any) {
    if (error?.name === 'AbortError' || String(error?.message || '').includes('Failed to fetch')) {
      return { available: false, data: null, status: 0, code: 'challenge_cloud_unreachable' };
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function query(input: any, scope: any, extra: Record<string, any> = {}) {
  const params = new URLSearchParams();
  params.set('target', String(input?.target || '20'));
  params.set('rule', String(input?.rule || 'all'));
  params.set('visits', String(Math.max(1, Number(input?.visits || 1))));
  if (input?.setMode) params.set('setMode', String(input.setMode));
  if (input?.setTarget) params.set('setTarget', String(input.setTarget));
  if (input?.legMode) params.set('legMode', String(input.legMode));
  if (input?.legTarget) params.set('legTarget', String(input.legTarget));
  if (scope?.type === 'team' && scope?.teamKey) {
    params.set('scope', 'team');
    params.set('teamKey', String(scope.teamKey));
  } else {
    params.set('scope', 'public');
  }
  for (const [key, value] of Object.entries(extra)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  return params.toString();
}

export async function submitChallengeFishCloud(input:any):Promise<ChallengeCloudResult<any>>{return request('/fish-submit',{method:'POST',body:JSON.stringify(input)});}

export async function submitChallengeChainBatchCloud(input: any): Promise<ChallengeCloudResult<any>> {
  return request('/chain-submit', {method:'POST',body:JSON.stringify(input)});
}

export async function submitChallengeScoreCloud(input: any): Promise<ChallengeCloudResult<any>> {
  return request('/submit', {
    method: 'POST',
    body: JSON.stringify(input || {}),
  });
}

export async function syncChallengeIdentityCloud(input: { displayName?: string | null; avatarUrl?: string | null; countryCode?: string | null }): Promise<ChallengeCloudResult<any>> {
  return request('/profile', {
    method: 'POST',
    body: JSON.stringify(input || {}),
  });
}

export async function fetchChallengeLeaderboardCloud(input: any, limit: number, scope: any): Promise<ChallengeCloudResult<any>> {
  return request(`?${query(input, scope, { limit })}`);
}

export async function fetchChallengeLeaderboardDetailCloud(input: any, userId: string, scope: any): Promise<ChallengeCloudResult<any>> {
  return request(`/detail?${query(input, scope, { userId })}`);
}

export const submitImpactCloud=(input:any)=>request<any>('/impact-submit',{method:'POST',body:JSON.stringify(input)});
export const fetchChallengeCatalogCloud=(mode='all',page=0)=>request<any>('/catalog?'+new URLSearchParams({mode,page:String(page)}).toString());

export const submitArcadeCloud=(input:any)=>request<any>('/arcade-submit',{method:'POST',body:JSON.stringify(input)});

export const fetchChallengeStandingsCloud=(input:any,scope:any,page=0,country='',period:OnlinePeriod='all')=>request<any>(`/standings?${query(input,scope,{page,country,period})}`);

export const fetchOnlineDuelsCloud=(page=0,filter="all")=>request<any>(`/duels?${new URLSearchParams({page:String(page),filter})}`);
export const createOnlineDuelCloud=(target:string,recipientId:string)=>request<any>('/duels',{method:'POST',body:JSON.stringify({target,recipientId})});
export const actOnlineDuelCloud=(action:'decline'|'cancel',duelId:string)=>request<any>(`/duels/${action}`,{method:'POST',body:JSON.stringify({duelId})});
export const finishOnlineDuelCloud=(input:any)=>request<any>('/duels/finish',{method:'POST',body:JSON.stringify(input)});
export const publishOnlineRulesCloud=(target:string)=>request<any>('/publish-rules',{method:'POST',body:JSON.stringify({target})});

export const fetchChallengeActivityCloud=(page=0)=>request<any>(`/activity?page=${page}`);

export const fetchOnlineNotificationsCloud=()=>request<any>('/duels/notifications');
export const readOnlineNotificationsCloud=(expectedUserId:string,events:{duel_id:string;event_kind:string}[])=>request<any>('/duels/notifications/read',{method:'POST',body:JSON.stringify({expectedUserId,events})});
export const fetchOnlineDuelDetailCloud=(id:string)=>request<any>(`/duels/detail?${new URLSearchParams({id})}`);

export const submitLegacyCloud=(input:any)=>request<any>('/legacy-submit',{method:'POST',body:JSON.stringify(input)});

// P8 contextual matches: use the same authenticated Cloudflare transport as existing challenges.
export const fetchContextMatchesCloud=(mode:string,source:'local'|'room',page=0,key='',period:OnlinePeriod='all',country='')=>request<{ok:boolean;ranked:boolean;countries?:string[];hasMore:boolean;rows:(import('./challengeContextOnline').ContextPublicMatch&{mine:boolean})[]}>(`/context-matches?${new URLSearchParams({mode,source,page:String(page),key,period,country})}`);
export const publishContextMatchCloud=(input:any)=>request<any>('/context-matches/publish-local',{method:'POST',body:JSON.stringify(input)});
export const removeContextMatchCloud=(id:string,expectedUserId:string)=>request<any>('/context-matches/remove',{method:'POST',body:JSON.stringify({id,expectedUserId})});
export type ContextRoomSummary={code:string;mode:import('./challengeContextOnline').ContextMode;status:import('./challengeContextOnline').ContextRoomView['status'];updatedAt:string;isHost:boolean;joined:number;capacity:number};
export const fetchContextRoomsCloud=(page=0,status:ContextRoomSummary['status']|'all'='all')=>request<{ok:boolean;rooms:ContextRoomSummary[];hasMore:boolean}>(`/context-rooms?${new URLSearchParams({page:String(page),status})}`);
export const fetchContextRoomCloud=(code:string)=>request<{ok:boolean;room:import('./challengeContextOnline').ContextRoomView}>(`/context-rooms/detail?${new URLSearchParams({code})}`);
export const actContextRoomCloud=(action:'create'|'join'|'assign'|'start'|'hit'|'undo'|'cancel'|'leave'|'publish',input:any)=>request<{ok:boolean;room?:import('./challengeContextOnline').ContextRoomView;left?:boolean}>(`/context-rooms/${action}`,{method:'POST',body:JSON.stringify(input)});

export type ContextRoomNotification={code:string;mode:import('./challengeContextOnline').ContextMode;kind:'ready'|'playing'|'finished'|'cancelled';updatedAt:string};
export const fetchContextNotificationsCloud=()=>request<{ok:boolean;userId:string;unread:number;events:ContextRoomNotification[]}>('/context-rooms/notifications');
export const readContextNotificationCloud=(expectedUserId:string,event:ContextRoomNotification)=>request<{ok:boolean}>('/context-rooms/notifications/read',{method:'POST',body:JSON.stringify({expectedUserId,code:event.code,kind:event.kind})});

/** Invoke before deleting the Supabase identity, never after revoking its token. */
export async function purgeContextAccountCloud(expectedUserId:string):Promise<void>{
 const result=await request<{ok:boolean}>('/context-rooms/purge-account',{method:'POST',body:JSON.stringify({expectedUserId,confirm:true})});
 if(!result.available||!result.data?.ok)throw new Error('Suppression des données Challenge multijoueurs indisponible. Réessaie avant de supprimer ton compte.');
}

export const submitSpiderCloud=(input:any)=>request<any>('/spider-submit',{method:'POST',body:JSON.stringify(input)});

export const submitPerfectSegmentsCloud=(input:any)=>request<any>('/perfect-submit',{method:'POST',body:JSON.stringify(input)});
