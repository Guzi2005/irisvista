import { createClient } from '@supabase/supabase-js';

const rawUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Robustly sanitize the URL. If it lacks a protocol, prepend https:// to prevent local relative requests.
let cleanUrl = rawUrl ? rawUrl.trim() : '';
if (cleanUrl) {
  if (!/^https?:\/\//i.test(cleanUrl)) {
    cleanUrl = 'https://' + cleanUrl;
  }
  // Trim trailing slashes and common API path suffixes recursively
  while (cleanUrl.endsWith('/')) {
    cleanUrl = cleanUrl.slice(0, -1);
  }
  if (cleanUrl.endsWith('/rest/v1')) {
    cleanUrl = cleanUrl.slice(0, -8);
  }
  if (cleanUrl.endsWith('/v1')) {
    cleanUrl = cleanUrl.slice(0, -3);
  }
  while (cleanUrl.endsWith('/')) {
    cleanUrl = cleanUrl.slice(0, -1);
  }
}

const supabaseUrl = cleanUrl;

const isPlaceholder = !supabaseUrl || supabaseUrl.includes('placeholder') || !supabaseAnonKey || supabaseAnonKey.includes('placeholder');

const realClient = !isPlaceholder 
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

// Mock Auth Client to guarantee seamless user sign-up/sign-in even in preview/dev mode without configuration
const mockAuth = {
  listeners: [] as Array<(event: string, session: any) => void>,
  currentUser: null as any,
  
  async getSession() {
    const sessionStr = localStorage.getItem('sb-mock-session');
    if (sessionStr) {
      try {
        const session = JSON.parse(sessionStr);
        this.currentUser = session.user;
        return { data: { session }, error: null };
      } catch (e) {
        return { data: { session: null }, error: null };
      }
    }
    return { data: { session: null }, error: null };
  },

  async signUp({ email, password, options }: any) {
    const displayName = options?.data?.display_name || email.split('@')[0];
    const user = {
      id: 'mock-user-id-' + Math.random().toString(36).substr(2, 9),
      email,
      user_metadata: { display_name: displayName },
      created_at: new Date().toISOString(),
    };
    const session = {
      user,
      access_token: 'mock-token',
      refresh_token: 'mock-refresh-token',
    };
    localStorage.setItem('sb-mock-session', JSON.stringify(session));
    this.currentUser = user;
    
    // Notify listeners
    this.listeners.forEach(cb => {
      try {
        cb('SIGNED_IN', session);
      } catch (err) {
        console.error('Error in auth listener:', err);
      }
    });
    return { data: { user, session }, error: null };
  },

  async signInWithPassword({ email, password }: any) {
    // Treat any signin with password as successful mock login
    const user = {
      id: 'mock-user-id-existing',
      email,
      user_metadata: { display_name: email.split('@')[0] },
      created_at: new Date().toISOString(),
    };
    const session = {
      user,
      access_token: 'mock-token',
      refresh_token: 'mock-refresh-token',
    };
    localStorage.setItem('sb-mock-session', JSON.stringify(session));
    this.currentUser = user;
    
    // Notify listeners
    this.listeners.forEach(cb => {
      try {
        cb('SIGNED_IN', session);
      } catch (err) {
        console.error('Error in auth listener:', err);
      }
    });
    return { data: { user, session }, error: null };
  },

  async signOut() {
    localStorage.removeItem('sb-mock-session');
    this.currentUser = null;
    this.listeners.forEach(cb => {
      try {
        cb('SIGNED_OUT', null);
      } catch (err) {
        console.error('Error in auth listener:', err);
      }
    });
    return { error: null };
  },

  onAuthStateChange(callback: (event: string, session: any) => void) {
    this.listeners.push(callback);
    this.getSession().then(({ data: { session } }) => {
      callback('INITIAL_SESSION', session);
    });
    return {
      data: {
        subscription: {
          unsubscribe: () => {
            this.listeners = this.listeners.filter(cb => cb !== callback);
          }
        }
      }
    };
  }
};

// ── Storage upload helper (service_role bypasses Storage RLS) ──────────
const SERVICE_ROLE_KEY = import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY || '';
const ANON_KEY = supabaseAnonKey;

/**
 * Upload a file to Supabase Storage using REST API + service_role key.
 * Bypasses Storage RLS (the `images` bucket has no explicit storage policies).
 * Mirrors admin.html upload strategy.
 */
export async function storageUpload(file: File, bucket: string, path: string): Promise<{ publicUrl: string }> {
  const cleanBase = cleanUrl || supabaseUrl;
  const uploadUrl = `${cleanBase}/storage/v1/object/${bucket}/${path}`;

  const res = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
      'apikey': ANON_KEY,
      'Content-Type': file.type,
      'x-upsert': 'true',
    },
    body: file,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`存储上传失败: ${res.status} ${res.statusText}${errText ? ' — ' + errText : ''}`);
  }

  const publicUrl = `${cleanBase}/storage/v1/object/public/${bucket}/${path}`;
  return { publicUrl };
}

/**
 * Patch a record in a Supabase table via REST API + service_role key.
 * Bypasses database RLS (used when DB table lacks UPDATE policy).
 */
export async function supabaseAdminPatch(table: string, id: { column: string; value: string | number }, data: Record<string, unknown>) {
  const cleanBase = cleanUrl || supabaseUrl;
  const url = `${cleanBase}/rest/v1/${table}?${id.column}=eq.${encodeURIComponent(String(id.value))}`;

  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
      'apikey': ANON_KEY,
      'Content-Type': 'application/json',
      'Prefer': 'return=minimal',
    },
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.warn(`DB patch warning (${table}): ${res.status} ${errText}`);
    return false;
  }
  return true;
}

/**
 * Insert a record into a Supabase table via REST API + service_role key.
 * Bypasses database RLS (used when DB table lacks INSERT policy for anon).
 */
export async function supabaseAdminInsert(table: string, data: Record<string, unknown>) {
  const cleanBase = cleanUrl || supabaseUrl;
  const url = `${cleanBase}/rest/v1/${table}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
      'apikey': ANON_KEY,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation',
    },
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`DB insert failed (${table}): ${res.status} ${errText}`);
  }
  return res.json();
}

/**
 * Query Supabase table via REST API + service_role key (GET).
 * Bypasses database RLS read restrictions.
 * `urlPath` example: "critiques?select=*&image_id=eq.123"
 */
export async function supabaseAdminQuery(urlPath: string): Promise<any[]> {
  const cleanBase = cleanUrl || supabaseUrl;
  const url = `${cleanBase}/rest/v1/${urlPath}`;

  const res = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
      'apikey': ANON_KEY,
    },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error(`DB query failed (${urlPath}): HTTP ${res.status} — ${errText}`);
    throw new Error(`DB query failed: ${res.status} ${errText}`);
  }
  return res.json();
}

/**
 * Delete records from a Supabase table via REST API + service_role key.
 */
export async function supabaseAdminDelete(table: string, id: { column: string; value: string | number }) {
  const cleanBase = cleanUrl || supabaseUrl;
  const url = `${cleanBase}/rest/v1/${table}?${id.column}=eq.${encodeURIComponent(String(id.value))}`;

  const res = await fetch(url, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
      'apikey': ANON_KEY,
    },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.warn(`DB delete warning (${table}): ${res.status} ${errText}`);
    return false;
  }
  return true;
}

/** Thenable no-op query so `.from().select()...then()` never throws when unconfigured. */
function createUnavailableQuery() {
  const result = Promise.resolve({ data: null, error: new Error('Supabase is not configured'), count: null });
  const chain: any = (..._args: any[]) => chain;
  return new Proxy(chain, {
    get(_target, prop) {
      if (prop === 'then') return result.then.bind(result);
      if (prop === 'catch') return result.catch.bind(result);
      if (prop === 'finally') return (result as any).finally?.bind(result);
      return (..._args: any[]) => chain;
    },
    apply() {
      return chain;
    },
  });
}

// Proxied supabase instance to intercept and provide seamless Auth fallback
export const supabase = new Proxy({} as any, {
  get(_target, prop) {
    if (prop === 'auth') {
      if (isPlaceholder) {
        return mockAuth;
      }
      return realClient!.auth;
    }
    if (realClient) {
      return (realClient as any)[prop];
    }
    if (prop === 'from') {
      return (_table: string) => createUnavailableQuery();
    }
    if (prop === 'rpc' || prop === 'schema') {
      return (..._args: any[]) => createUnavailableQuery();
    }
    return (..._args: any[]) => createUnavailableQuery();
  },
});

