// Menyaring data sensitif sebelum event meninggalkan server.
const PATTERNS = [
  [/postgres(?:ql)?:\/\/[^\s'"]+/gi, '[DATABASE_URL]'],
  [/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[JWT]'],
  [/Bearer\s+[\w.~+/-]+=*/gi, 'Bearer [TOKEN]'],
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[EMAIL]'],
  [/((?:password|secret|token|apikey|api_key)\s*[=:]\s*)[^\s,;&'"]+/gi, '$1[FILTERED]'],
];

export const scrubText = (text) =>
  typeof text === 'string'
    ? PATTERNS.reduce(
        (result, [pattern, replacement]) => result.replace(pattern, replacement),
        text,
      )
    : text;

export const scrubEvent = (event) => {
  delete event.user;
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.query_string;
    event.request.url = scrubText(event.request.url?.split('?')[0]);
  }
  if (event.message) event.message = scrubText(event.message);
  for (const exception of event.exception?.values ?? []) {
    exception.value = scrubText(exception.value);
  }
  return event;
};
