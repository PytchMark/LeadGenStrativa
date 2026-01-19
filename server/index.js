const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.set('trust proxy', true);

const {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  ADMIN_USERNAME,
  ADMIN_PASSWORD,
  SESSION_SECRET,
  NODE_ENV,
  PORT
} = process.env;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.warn('Missing Supabase environment variables.');
}

const supabase = createClient(SUPABASE_URL || '', SUPABASE_SERVICE_ROLE_KEY || '', {
  auth: { persistSession: false }
});

const SESSION_COOKIE = 'strativa_admin_session';
const MERCHANT_COOKIE = 'strativa_merchant_session';

const jsonResponse = (res, status, payload) => {
  res.status(status).json(payload);
};

const errorResponse = (res, status, message, code = 'error') => {
  jsonResponse(res, status, { ok: false, error: { message, code } });
};

const createToken = (payload, secret) => {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(body)
    .digest('base64url');
  return `${body}.${signature}`;
};

const verifyToken = (token, secret) => {
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(body)
    .digest('base64url');
  if (signature.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch (error) {
    return null;
  }
};

const setSessionCookie = (res, name, value) => {
  res.cookie(name, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 8
  });
};

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      "default-src": ["'self'"],
      "script-src": ["'self'"],
      "style-src": ["'self'"],
      "img-src": ["'self'", 'data:'],
      "connect-src": ["'self'"],
      "font-src": ["'self'"],
      "object-src": ["'none'"],
      "base-uri": ["'self'"],
      "form-action": ["'self'"],
      "frame-ancestors": ["'none'"]
    }
  }
}));

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return errorResponse(res, 400, 'Invalid JSON payload.', 'invalid_json');
  }
  return next(err);
});

const requireAdmin = (req, res, next) => {
  const token = req.cookies[SESSION_COOKIE];
  const payload = verifyToken(token, SESSION_SECRET || '');
  if (!payload || payload.role !== 'admin') {
    return errorResponse(res, 401, 'Unauthorized.', 'unauthorized');
  }
  req.admin = payload;
  return next();
};

const requireMerchant = (req, res, next) => {
  const token = req.cookies[MERCHANT_COOKIE];
  const payload = verifyToken(token, SESSION_SECRET || '');
  if (!payload || payload.role !== 'merchant') {
    return errorResponse(res, 401, 'Unauthorized.', 'unauthorized');
  }
  req.merchant = payload;
  return next();
};

const safeHandler = (handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (error) {
    console.error('API error:', error.message);
    errorResponse(res, 500, 'Something went wrong.', 'server_error');
  }
};

app.post('/api/leads', safeHandler(async (req, res) => {
  const payload = req.body || {};
  const lead = {
    source: payload.source || 'storefront',
    page_url: payload.page_url || null,
    referrer: payload.referrer || null,
    utm_source: payload.utm_source || null,
    utm_medium: payload.utm_medium || null,
    utm_campaign: payload.utm_campaign || null,
    utm_term: payload.utm_term || null,
    utm_content: payload.utm_content || null,
    user_agent: req.get('user-agent') || null,
    ip_address: req.ip || null
  };

  const { data, error } = await supabase.from('leads').insert(lead).select('id').single();
  if (error) {
    return errorResponse(res, 500, 'Unable to create lead.', 'lead_create_failed');
  }
  return jsonResponse(res, 200, { ok: true, data: { lead_id: data.id } });
}));

app.patch('/api/leads/:id', safeHandler(async (req, res) => {
  const leadId = req.params.id;
  const payload = req.body || {};
  const allowed = [
    'full_name',
    'email',
    'phone_whatsapp',
    'project_type',
    'land_access',
    'property_status',
    'build_readiness',
    'previous_estimates',
    'financing_methods',
    'nht_status',
    'parish',
    'vision',
    'readiness_level',
    'cost_risk',
    'financing_opportunity',
    'potential_add_ons'
  ];

  const update = allowed.reduce((acc, key) => {
    if (payload[key] !== undefined) acc[key] = payload[key];
    return acc;
  }, {});

  if (Object.keys(update).length === 0) {
    return errorResponse(res, 400, 'No valid fields provided.', 'validation_error');
  }

  update.updated_at = new Date().toISOString();

  const { error } = await supabase.from('leads').update(update).eq('id', leadId);
  if (error) {
    return errorResponse(res, 500, 'Unable to update lead.', 'lead_update_failed');
  }

  return jsonResponse(res, 200, { ok: true, data: { lead_id: leadId } });
}));

app.post('/api/leads/:id/events', safeHandler(async (req, res) => {
  const leadId = req.params.id;
  const payload = req.body || {};
  const event = {
    lead_id: leadId,
    event_type: payload.event_type || 'event',
    metadata: payload.metadata || {},
    created_at: new Date().toISOString()
  };
  const { error } = await supabase.from('lead_events').insert(event);
  if (error) {
    return errorResponse(res, 500, 'Unable to record event.', 'event_failed');
  }
  return jsonResponse(res, 200, { ok: true, data: { lead_id: leadId } });
}));

app.post('/api/admin/login', safeHandler(async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return errorResponse(res, 400, 'Missing credentials.', 'validation_error');
  }
  if (username !== ADMIN_USERNAME || password !== ADMIN_PASSWORD) {
    return errorResponse(res, 401, 'Invalid credentials.', 'unauthorized');
  }
  const token = createToken({ role: 'admin', exp: Date.now() + 1000 * 60 * 60 * 8 }, SESSION_SECRET || '');
  setSessionCookie(res, SESSION_COOKIE, token);
  return jsonResponse(res, 200, { ok: true, data: { role: 'admin' } });
}));

app.post('/api/merchant/login', safeHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return errorResponse(res, 400, 'Missing credentials.', 'validation_error');
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, display_name, password_hash')
    .eq('email', email)
    .maybeSingle();

  if (error || !data) {
    return errorResponse(res, 401, 'Invalid credentials.', 'unauthorized');
  }

  const match = await bcrypt.compare(password, data.password_hash || '');
  if (!match) {
    return errorResponse(res, 401, 'Invalid credentials.', 'unauthorized');
  }

  const token = createToken({ role: 'merchant', merchant_id: data.id, exp: Date.now() + 1000 * 60 * 60 * 8 }, SESSION_SECRET || '');
  setSessionCookie(res, MERCHANT_COOKIE, token);
  return jsonResponse(res, 200, { ok: true, data: { merchant_id: data.id, display_name: data.display_name } });
}));

const applyPagination = (query, cursor) => {
  if (!cursor) return query;
  const [createdAt, id] = cursor.split('|');
  if (createdAt && id) {
    return query.or(`created_at.lt.${createdAt},and(created_at.eq.${createdAt},id.lt.${id})`);
  }
  return query;
};

app.get('/api/admin/leads', requireAdmin, safeHandler(async (req, res) => {
  const search = (req.query.search || '').trim();
  const limit = Math.min(parseInt(req.query.limit || '20', 10), 50);
  const cursor = req.query.cursor || '';

  let query = supabase
    .from('leads')
    .select('*')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit);

  if (search) {
    query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%,phone_whatsapp.ilike.%${search}%`);
  }

  query = applyPagination(query, cursor);

  const { data, error } = await query;
  if (error) {
    return errorResponse(res, 500, 'Unable to fetch leads.', 'lead_list_failed');
  }

  const nextCursor = data.length === limit
    ? `${data[data.length - 1].created_at}|${data[data.length - 1].id}`
    : null;

  return jsonResponse(res, 200, { ok: true, data: { items: data, next_cursor: nextCursor } });
}));

app.get('/api/merchant/leads', requireMerchant, safeHandler(async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '20', 10), 50);
  const cursor = req.query.cursor || '';
  const merchantId = req.merchant.merchant_id;

  let query = supabase
    .from('leads')
    .select('*')
    .eq('merchant_id', merchantId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit);

  query = applyPagination(query, cursor);

  const { data, error } = await query;
  if (error) {
    return errorResponse(res, 500, 'Unable to fetch leads.', 'lead_list_failed');
  }

  const nextCursor = data.length === limit
    ? `${data[data.length - 1].created_at}|${data[data.length - 1].id}`
    : null;

  return jsonResponse(res, 200, { ok: true, data: { items: data, next_cursor: nextCursor } });
}));

app.get('/api/admin/merchants', requireAdmin, safeHandler(async (req, res) => {
  const search = (req.query.search || '').trim();
  const limit = Math.min(parseInt(req.query.limit || '20', 10), 50);
  const cursor = req.query.cursor || '';

  let query = supabase
    .from('profiles')
    .select('id, display_name, email, created_at')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit);

  if (search) {
    query = query.or(`display_name.ilike.%${search}%,email.ilike.%${search}%`);
  }

  query = applyPagination(query, cursor);

  const { data, error } = await query;
  if (error) {
    return errorResponse(res, 500, 'Unable to fetch merchants.', 'merchant_list_failed');
  }

  const nextCursor = data.length === limit
    ? `${data[data.length - 1].created_at}|${data[data.length - 1].id}`
    : null;

  return jsonResponse(res, 200, { ok: true, data: { items: data, next_cursor: nextCursor } });
}));

app.use('/storefront', express.static(path.join(__dirname, '..', 'storefront')));
app.use('/merchant', express.static(path.join(__dirname, '..', 'merchant')));
app.use('/admin', express.static(path.join(__dirname, '..', 'admin')));

app.get('/', (req, res) => {
  res.redirect('/storefront');
});

app.use((req, res) => {
  errorResponse(res, 404, 'Not found.', 'not_found');
});

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.message);
  errorResponse(res, 500, 'Server error.', 'server_error');
});

app.listen(PORT || 8080, () => {
  console.log(`Server listening on ${PORT || 8080}`);
});
