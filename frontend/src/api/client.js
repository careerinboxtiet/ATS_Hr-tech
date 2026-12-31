/** Where the API is. The app can live under a path of a website, like /ats/, which is set when it is built. */
export const API = `${import.meta.env.BASE_URL}api/v1`;

let csrfToken = null;

export class ApiError extends Error {
  constructor({ code, message, fields, details, requestId }) {
    super(message);
    Object.assign(this, { code, fields, details, requestId });
  }
}

const offline = () => new ApiError({ code: 'OFFLINE', message: "We can't reach the server. Check your connection and try again." });
const broken = (requestId) => new ApiError({ code: 'INTERNAL', message: 'Something went wrong on our side. Try again.', requestId });

/**
 * The only place that talks to the server. Every failure leaves here as an ApiError with text fit to show.
 * A page opened from an emailed link may send its token before /me has answered, so a refusal without a
 * CSRF token fetches one and tries again. With a token it is final: another tab may have logged in as someone else.
 */
export async function api(method, path, body) {
  try {
    return await send(method, path, body);
  } catch (err) {
    if (err.code !== 'CSRF_FAILED' || csrfToken) throw err;
    await send('GET', '/me');
    return send(method, path, body);
  }
}

async function send(method, path, body) {
  let res;
  const isFile = body instanceof FormData;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: { ...(body && !isFile && { 'Content-Type': 'application/json' }), ...(csrfToken && { 'X-CSRF-Token': csrfToken }) },
      body: isFile ? body : body && JSON.stringify(body),
    });
  } catch {
    throw offline();
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw data?.error ? new ApiError(data.error) : broken(res.headers.get('x-request-id'));
  if (data.csrfToken) csrfToken = data.csrfToken;
  return data;
}

export const forgetCsrfToken = () => { csrfToken = null; };
